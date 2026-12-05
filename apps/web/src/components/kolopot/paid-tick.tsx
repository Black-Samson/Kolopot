"use client";

import { CheckCircle2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

/** The "paid" moment: the tick pops in once. Static when the phone asks for reduced motion. */
export function PaidTick() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"
      initial={reduce ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
      aria-hidden
    >
      <CheckCircle2 className="size-6" />
    </motion.span>
  );
}
