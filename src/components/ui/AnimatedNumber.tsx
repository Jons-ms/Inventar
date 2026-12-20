import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

/** Лічильник: нове значення «виїжджає» вгору або вниз залежно від напрямку зміни. */
export function AnimatedNumber({ value, format }: { value: number; format: (v: number) => string }) {
  const [state, setState] = useState({ value, dir: 1 });
  if (state.value !== value) setState({ value, dir: value > state.value ? 1 : -1 });
  const dir = state.value !== value ? (value > state.value ? 1 : -1) : state.dir;
  return (
    <span className="relative inline-flex overflow-hidden tabular">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: dir * 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: dir * -14, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {format(value)}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
