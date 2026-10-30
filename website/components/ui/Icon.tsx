import { cn } from '@/lib/cn';

type Props = {
  /** Material Symbols name, e.g. "local_fire_department". Add new names to scripts/icons.txt. */
  name: string;
  fill?: boolean;
  size?: number;
  className?: string;
  /** Give a label only when the icon carries meaning on its own; otherwise it is hidden from screen readers. */
  label?: string;
};

export function Icon({ name, fill, size = 24, className, label }: Props) {
  return (
    <span
      className={cn('ms', fill && 'ms-fill', className)}
      style={{ fontSize: size }}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      {name}
    </span>
  );
}
