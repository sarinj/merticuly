import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  cn(
    'button inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-transparent',
    'whitespace-nowrap px-[15px] py-[7px] text-sm/5 font-semibold',
    '[&_svg]:shrink-0 [&_img]:shrink-0 disabled:opacity-[0.55]'
  ),
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white [&:hover:enabled]:bg-[#075985]',
        outline:
          'bg-white border-line [&:hover:enabled]:bg-surface [&:hover:enabled]:border-[#7dd3fc]',
        warning:
          'bg-amber-soft text-warning border-[#fbbf24] [&:hover:enabled]:bg-[#fde68a]',
      },
      size: {
        default: '',
        small:
          'button-small text-[12px] min-h-[26px] py-[3px] px-2 gap-[5px] leading-[18px]',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  }
);

interface ButtonProps
  extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  asChild,
  variant,
  size,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...(asChild ? {} : { type })}
      {...props}
    />
  );
}
