import { useId, type ComponentProps, type ReactNode } from 'react';

export function Button({ variant = 'secondary', className = '', type = 'button', ...props }: ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger' }) {
  return <button type={type} className={`ui-button ui-button-${variant} ${className}`} {...props} />;
}
export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`ui-input ${className}`} {...props} />;
}
export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`ui-input ${className}`} {...props} />;
}
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode }) {
  const id = useId();
  return <div className="ui-field"><label htmlFor={id}>{label}</label>{children({ id, 'aria-describedby': hint || error ? id + '-help' : undefined, 'aria-invalid': error ? true : undefined })}{(hint || error) && <p id={id + '-help'} className={error ? 'ui-error' : 'ui-help'}>{error || hint}</p>}</div>;
}
export function Panel({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={`ui-panel ${className}`} {...props} />;
}
export function Badge({ tone = 'neutral', className = '', ...props }: ComponentProps<'span'> & { tone?: 'neutral' | 'success' | 'warning' | 'danger' }) {
  return <span className={`ui-badge ui-tone-${tone} ${className}`} {...props} />;
}
export function Notice({ tone = 'neutral', className = '', ...props }: ComponentProps<'div'> & { tone?: 'neutral' | 'success' | 'warning' | 'danger' }) {
  return <div className={`ui-notice ui-tone-${tone} ${className}`} {...props} />;
}
export function Disclosure({ title, children, ...props }: ComponentProps<'details'> & { title: string }) {
  return <details className="ui-disclosure" {...props}><summary>{title}</summary><div>{children}</div></details>;
}
