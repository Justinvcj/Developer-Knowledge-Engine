export const springs = {
  snappy: { stiffness: 520, damping: 38 },
  smooth: { stiffness: 300, damping: 32 },
  gentle: { stiffness: 170, damping: 26 },
} as const;

export const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 8 },
};

export const fade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

export const scaleTap = {
  whileTap: { scale: 0.97 },
  transition: { type: 'spring' as const, ...springs.snappy },
};

export const stagger = (index: number, baseDelay = 0.03) => ({
  transition: {
    type: 'spring' as const,
    ...springs.smooth,
    delay: index * baseDelay,
  },
});
