"""
utils/dave_patch.py
-------------------
Patches discord.py 2.7.1's DAVE (E2EE voice) state machine so that
`davey.DaveSession.prepare_transition()` and `execute_transition()` are
actually invoked during MLS commits, welcomes, and DAVE transitions.

Without this patch, `dave_session.ready` remains False (`can_encrypt=False`),
causing discord.py to send unencrypted Opus packets that Discord's voice
servers silently drop when DAVE v1 is enforced.
"""
import logging
import struct

import discord.gateway as _gw
import discord.voice_state as _vs

log = logging.getLogger("dave_patch")
_PATCHED = False


def apply_dave_patch() -> None:
    """Idempotently patch VoiceConnectionState and DiscordVoiceWebSocket for DAVE."""
    global _PATCHED
    if _PATCHED or not getattr(_vs, "has_dave", False):
        return

    import davey  # type: ignore

    _orig_execute_transition = _vs.VoiceConnectionState._execute_transition
    _orig_received_message = _gw.DiscordVoiceWebSocket.received_message

    async def _patched_execute_transition(self, transition_id: int) -> None:
        await _orig_execute_transition(self, transition_id)
        if self.dave_session is not None:
            try:
                executed = self.dave_session.execute_transition(transition_id)
                log.debug(
                    "DAVE execute_transition(%s) -> %s (ready=%s, epoch=%s)",
                    transition_id,
                    executed,
                    self.dave_session.ready,
                    self.dave_session.epoch,
                )
            except Exception as exc:
                log.warning("DAVE execute_transition(%s) failed: %s", transition_id, exc)

    async def _patched_received_message(self, msg: dict) -> None:
        await _orig_received_message(self, msg)
        op = msg.get("op")
        data = msg.get("d")
        if op == self.DAVE_PREPARE_TRANSITION and isinstance(data, dict):
            state = self._connection
            if state.dave_session is not None:
                try:
                    state.dave_session.prepare_transition(
                        data["transition_id"],
                        data["protocol_version"],
                    )
                except Exception as exc:
                    log.warning("DAVE prepare_transition failed: %s", exc)

    async def _patched_received_binary_message(self, msg: bytes) -> None:
        self.seq_ack = struct.unpack_from(">H", msg, 0)[0]
        op = msg[2]
        state = self._connection

        if state.dave_session is None:
            return

        if op == self.MLS_EXTERNAL_SENDER:
            state.dave_session.set_external_sender(msg[3:])
        elif op == self.MLS_PROPOSALS:
            optype = msg[3]
            result = state.dave_session.process_proposals(
                davey.ProposalsOperationType.append if optype == 0 else davey.ProposalsOperationType.revoke,
                msg[4:],
            )
            if isinstance(result, davey.CommitWelcome):
                await self.send_binary(
                    _gw.DiscordVoiceWebSocket.MLS_COMMIT_WELCOME,
                    result.commit + result.welcome if result.welcome else result.commit,
                )
        elif op == self.MLS_ANNOUNCE_COMMIT_TRANSITION:
            transition_id = struct.unpack_from(">H", msg, 3)[0]
            try:
                state.dave_session.process_commit(msg[5:])
                state.dave_session.prepare_transition(transition_id, state.dave_protocol_version)
                if transition_id == 0:
                    state.dave_session.execute_transition(0)
                else:
                    state.dave_pending_transitions[transition_id] = state.dave_protocol_version
                    await self.send_transition_ready(transition_id)
            except Exception as exc:
                log.warning("MLS commit failed for transition %s: %s", transition_id, exc)
                await state._recover_from_invalid_commit(transition_id)
        elif op == self.MLS_WELCOME:
            transition_id = struct.unpack_from(">H", msg, 3)[0]
            try:
                state.dave_session.process_welcome(msg[5:])
                state.dave_session.prepare_transition(transition_id, state.dave_protocol_version)
                if transition_id == 0:
                    state.dave_session.execute_transition(0)
                else:
                    state.dave_pending_transitions[transition_id] = state.dave_protocol_version
                    await self.send_transition_ready(transition_id)
            except Exception as exc:
                log.warning("MLS welcome failed for transition %s: %s", transition_id, exc)
                await state._recover_from_invalid_commit(transition_id)

    _vs.VoiceConnectionState._execute_transition = _patched_execute_transition
    _gw.DiscordVoiceWebSocket.received_message = _patched_received_message
    _gw.DiscordVoiceWebSocket.received_binary_message = _patched_received_binary_message
    _PATCHED = True
    log.info("Applied DAVE E2EE transition patch for discord.py + davey")
