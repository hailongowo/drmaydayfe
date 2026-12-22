import { type ReactNode, useState } from 'react';

import { ChevronMorphIcon } from '@/features/shared/MorphingIcons';

type Props = {
  header: ReactNode;
  children: ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  badge?: ReactNode;
  className?: string;
};

/**
 * Collapsible card that smoothly grows from its header origin when expanded,
 * fading & sliding its details into view while rotating the chevron 180deg.
 * Ported from mobile/src/shared/motion/ExpandableCard.tsx.
 */
export function ExpandableCard({
  header,
  children,
  defaultExpanded = true,
  expanded: controlledExpanded,
  onToggle,
  badge,
  className = '',
}: Props) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isControlled = controlledExpanded !== undefined;
  const expanded = isControlled ? controlledExpanded : internalExpanded;

  function handleToggle() {
    if (onToggle) {
      onToggle();
    } else {
      setInternalExpanded(prev => !prev);
    }
  }

  return (
    <section className={`card exp-card ${expanded ? 'exp-open' : ''} ${className}`.trim()}>
      <button
        type="button"
        className="exp-header"
        aria-expanded={expanded}
        onClick={handleToggle}
      >
        <div className="exp-header-main">{header}</div>
        <div className="exp-header-right">
          {badge}
          <ChevronMorphIcon expanded={expanded} color="var(--pri)" size={20} />
        </div>
      </button>

      <div className={`exp-collapse ${expanded ? 'open' : ''}`} aria-hidden={!expanded}>
        <div className="exp-collapse-inner">
          <div className="exp-body">{children}</div>
        </div>
      </div>
    </section>
  );
}
