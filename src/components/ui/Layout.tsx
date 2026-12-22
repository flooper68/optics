import type { ComponentProps, ReactNode } from 'react';

/* Layout components own spacing. Children should not add outer margins. */

export function Flow({ fields = false, className = '', ...props }: ComponentProps<'div'> & { fields?: boolean }) {
  return <div className={`ui-flow ${fields ? 'ui-flow-fields' : ''} ${className}`} {...props} />;
}

export function Cluster({ center = false, className = '', ...props }: ComponentProps<'div'> & { center?: boolean }) {
  return <div className={`ui-cluster ${center ? 'ui-cluster-center' : ''} ${className}`} {...props} />;
}

export function Section({ title, level = 2, description, actions, className = '', children, ...props }: Omit<ComponentProps<'section'>, 'title'> & {
  title: ReactNode; level?: 2 | 3; description?: ReactNode; actions?: ReactNode;
}) {
  const Heading = level === 2 ? 'h2' : 'h3';
  const heading = <Heading className="ui-section-title">{title}</Heading>;
  return <section className={`ui-flow ui-section ${className}`} {...props}>
    {actions ? <div className="ui-section-header">{heading}<div className="ui-cluster">{actions}</div></div> : heading}
    {description && <p className="ui-caption">{description}</p>}
    {children}
  </section>;
}

export function Figure({ title, caption, compact = false, className = '', children, ...props }: Omit<ComponentProps<'figure'>, 'title'> & {
  title?: ReactNode; caption?: ReactNode; compact?: boolean;
}) {
  return <figure className={`ui-figure ui-flow ${compact ? 'ui-figure-compact' : ''} ${className}`} {...props}>
    {title && <figcaption className="ui-figure-title">{title}</figcaption>}
    {children}
    {caption && <p className="ui-caption">{caption}</p>}
  </figure>;
}

export function MetricList({ items, className = '', ...props }: ComponentProps<'dl'> & {
  items: { label: ReactNode; value: ReactNode; detail?: ReactNode }[];
}) {
  return <dl className={`ui-metrics ${className}`} {...props}>
    {items.map((item, index) => <div key={index}><dt>{item.label}</dt><dd>{item.value}{item.detail && <small>{item.detail}</small>}</dd></div>)}
  </dl>;
}
