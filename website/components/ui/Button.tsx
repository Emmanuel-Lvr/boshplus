import Link from 'next/link';
import type { ComponentProps, CSSProperties, MouseEventHandler, ReactNode } from 'react';

import { cn } from '@/lib/cn';

import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'success' | 'premium' | 'secondary' | 'rose' | 'dark' | 'whatsapp';
type Size = 'sm' | 'md' | 'lg' | 'icon' | 'icon-lg';

const VARIANTS: Record<ButtonVariant, { className: string; edge: string }> = {
  primary: { className: 'bg-primary-fill text-white', edge: 'var(--bp-primary-edge)' },
  success: { className: 'bg-mint text-night', edge: 'var(--bp-mint-edge)' },
  premium: { className: 'bg-xp text-night', edge: 'var(--bp-xp-edge)' },
  secondary: { className: 'bg-card text-ink border-[1.5px] border-line', edge: 'var(--bp-line)' },
  rose: { className: 'bg-rose text-night', edge: 'var(--bp-rose-edge)' },
  dark: { className: 'bg-night text-white', edge: '#000000' },
  // WhatsApp's own green; dark text, since white on it is too faint to read (about 2:1).
  whatsapp: { className: 'bg-[#25D366] text-night', edge: '#1DA851' },
};

const SIZES: Record<Size, string> = {
  sm: 'h-11 px-4 text-[15px] gap-1.5',
  md: 'h-12 px-5 text-base gap-2',
  lg: 'h-14 px-6 text-[17px] gap-2',
  icon: 'h-12 w-12 justify-center',
  'icon-lg': 'h-16 w-16 justify-center',
};

type Common = {
  variant?: ButtonVariant;
  size?: Size;
  icon?: string;
  iconRight?: string;
  iconFill?: boolean;
  className?: string;
  children?: ReactNode;
  'aria-label'?: string;
};

type AsLink = Common & {
  href: string;
  external?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  style?: CSSProperties;
  prefetch?: boolean;
  'aria-current'?: 'page' | 'location' | boolean;
};
type AsButton = Common & { href?: undefined } & Omit<ComponentProps<'button'>, 'className' | 'children' | 'ref'>;

/**
 * The BoshPlus tactile button: a solid edge under the face that shrinks as the button is pressed, and a springy
 * lift on hover / sink on tap (a right-hand icon nudges forward on hover). All of it is CSS (.tactile + .tactile-lift in globals.css), so the button is a
 * server component, costs nothing to hydrate and works before JavaScript loads. Reduced motion keeps it still.
 */
export function Button(props: AsLink | AsButton) {
  const { variant = 'primary', size = 'md', icon, iconRight, iconFill, className, children } = props;
  const v = VARIANTS[variant];
  const classes = cn(
    'group/btn tactile tactile-lift relative inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-extrabold no-underline',
    'disabled:cursor-not-allowed disabled:opacity-60',
    v.className,
    SIZES[size],
    className,
  );
  const style = { '--edge': v.edge } as CSSProperties;
  const iconSize = size === 'icon-lg' ? 32 : size === 'sm' ? 20 : 22;
  const inner = (
    <>
      {icon ? <Icon name={icon} fill={iconFill} size={iconSize} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={iconSize} className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/btn:translate-x-0.5" /> : null}
    </>
  );

  if ('href' in props && props.href !== undefined) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { href, external, variant: _v, size: _s, icon: _i, iconRight: _r, iconFill: _f, className: _c, children: _ch, style: own, ...rest } = props;
    const merged = { ...own, ...style };
    if (external) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className={classes} style={merged} aria-label={rest['aria-label']}>
          {inner}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...rest} style={merged}>
        {inner}
      </Link>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { variant: _v, size: _s, icon: _i, iconRight: _r, iconFill: _f, className: _c, children: _ch, type = 'button', style: own, ...rest } = props as AsButton;
  return (
    <button type={type} className={classes} {...rest} style={{ ...own, ...style }}>
      {inner}
    </button>
  );
}
