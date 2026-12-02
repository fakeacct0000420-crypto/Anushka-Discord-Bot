import React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

export interface LightBeamButtonProps extends HTMLMotionProps<"button"> {
  children: React.ReactNode;
  className?: string;
  gradientColors?: [string, string, string];
}

/**
 * LightBeamButton
 *
 * A high-performance button with a rotating light beam border effect.
 * Uses CSS @property for smooth gradient rotation animations on the border.
 */
export function LightBeamButton({
  children,
  className,
  onClick,
  gradientColors = ["#dc2626", "#F5F2ED", "#8B0D1A"],
  ...props
}: LightBeamButtonProps) {
  const gradientString = `conic-gradient(from var(--gradient-angle), transparent 0%, ${gradientColors[0]} 40%, ${gradientColors[1]} 50%, transparent 60%, transparent 100%)`;

  return (
    <>
      <style>{`
        @property --gradient-angle {
          syntax: "<angle>";
          initial-value: 0deg;
          inherits: false;
        }
        @keyframes border-spin {
          from { --gradient-angle: 0deg; }
          to { --gradient-angle: 360deg; }
        }
        .animate-border-spin {
          animation: border-spin 2.2s linear infinite;
        }
      `}</style>

      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onClick}
        className={cn(
          "group relative isolate overflow-hidden rounded-full bg-neutral-950 px-7 py-3 text-sm font-medium text-[#F5F2ED] transition-all hover:bg-[#140a0b]",
          "shadow-[0_0_22px_-5px_rgba(220,38,38,0.35)] hover:shadow-[0_0_28px_-4px_rgba(220,38,38,0.6)]",
          className
        )}
        {...props}
      >
        <span className="relative z-10 flex items-center justify-center gap-2">
          {children}
        </span>

        {/* Rotating Gradient Border */}
        <div
          className="animate-border-spin absolute inset-0 -z-10 rounded-full p-[1px]"
          style={
            {
              "--gradient-angle": "0deg",
              background: gradientString,
            } as React.CSSProperties
          }
        />

        {/* Inner Background */}
        <div className="absolute inset-[1px] -z-10 rounded-full bg-neutral-950" />

        {/* Hover Radial Shine */}
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,rgba(220,38,38,0.2)_0%,transparent_60%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </motion.button>
    </>
  );
}

export default LightBeamButton;
