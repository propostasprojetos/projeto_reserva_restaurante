import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { HelpCircle, Info } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface HelpTipProps {
  text: string;
  label?: string;
  className?: string;
  align?: 'left' | 'right' | 'center';
}

/**
 * Balão explicativo acessível que funciona tanto com mouse (hover/focus)
 * quanto com toque no celular (clique/tap), fechando ao clicar fora ou apertar Esc.
 */
export function HelpTip({
  text,
  label = 'Ajuda sobre este campo',
  className,
  align = 'left',
}: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const positionClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0 sm:left-1/2 sm:-translate-x-1/2';

  return (
    <span
      ref={containerRef}
      className={cn('relative inline-flex items-center align-middle', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'absolute bottom-full z-50 mb-2 w-60 max-w-[75vw] rounded-xl border border-primary/20 bg-primary px-3 py-2 text-[11px] font-normal leading-relaxed text-primary-foreground shadow-lg',
            positionClass
          )}
        >
          {text}
        </span>
      )}
    </span>
  );
}

interface FieldLabelProps {
  htmlFor?: string;
  tip: string;
  children: ReactNode;
  className?: string;
  tipAlign?: 'left' | 'right' | 'center';
}

/**
 * Rótulo de campo acompanhado de balão explicativo padronizado.
 */
export function FieldLabel({ htmlFor, tip, children, className, tipAlign }: FieldLabelProps) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{children}</Label>
      <HelpTip text={tip} align={tipAlign} />
    </div>
  );
}

interface TabIntroProps {
  title: string;
  description: string;
  tip?: string;
  className?: string;
}

/**
 * Faixa explicativa no topo de cada aba/página do painel administrativo.
 */
export function TabIntro({ title, description, tip, className }: TabIntroProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3.5 text-xs leading-relaxed',
        className
      )}
    >
      <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" aria-hidden="true" />
      <div className="space-y-1 min-w-0">
        <p className="text-sm font-semibold text-primary">{title}</p>
        <p className="text-foreground/85">{description}</p>
        {tip && (
          <p className="text-muted-foreground">
            <strong>Dica:</strong> {tip}
          </p>
        )}
      </div>
    </div>
  );
}
