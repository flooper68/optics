import * as RadixSelect from '@radix-ui/react-select';
import { Children, Fragment, isValidElement, useState, type ComponentProps, type ReactNode } from 'react';

type Option = { value: string; label: ReactNode; disabled?: boolean };
type Props = Omit<ComponentProps<'button'>, 'value' | 'defaultValue' | 'onChange' | 'children'> & {
  value?: string | number;
  defaultValue?: string | number;
  children: ReactNode;
  required?: boolean;
  onChange?: (event: { target: { value: string } }) => void;
};
function text(node: ReactNode): string {
  return Children.toArray(node).map(child => isValidElement<{children?: ReactNode}>(child) ? text(child.props.children) : String(child)).join('');
}
function options(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(child)) return [];
    if (child.type === Fragment) return options(child.props.children);
    if (child.type !== 'option') throw new Error('Select children must be option elements or fragments.');
    return [{ value: String(child.props.value ?? text(child.props.children)), label: child.props.children, disabled: child.props.disabled }];
  });
}
/** Single selection with existing option markup; the popup uses Radix keyboard/focus behavior.
 * onChange deliberately exposes only target.value, not a fabricated DOM event.
 */
export default function Select({ value, defaultValue, onChange, children, className = '', disabled, required, name, ...props }: Props) {
  const items = options(children);
  const [local, setLocal] = useState(String(defaultValue ?? items[0]?.value ?? ''));
  const selected = String(value ?? local);
  // Encoding permits a real "All" option with an empty value (Radix reserves empty for placeholders).
  return <RadixSelect.Root value={'v:' + selected} onValueChange={next => {
    const value = next.slice(2);
    setLocal(value);
    onChange?.({ target: { value } });
  }} disabled={disabled} required={required}>
    {name && <input type="hidden" name={name} value={selected} disabled={disabled} />}
    <RadixSelect.Trigger {...props} className={`ui-select ${className}`}>
      <RadixSelect.Value>{items.find(item => item.value === selected)?.label ?? 'Choose an option'}</RadixSelect.Value>
      <RadixSelect.Icon className="ui-select-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></RadixSelect.Icon>
    </RadixSelect.Trigger>
    <RadixSelect.Portal><RadixSelect.Content className="ui-select-content" position="popper" sideOffset={5} collisionPadding={12}>
      <RadixSelect.ScrollUpButton className="ui-select-scroll">⌃</RadixSelect.ScrollUpButton>
      <RadixSelect.Viewport className="ui-select-viewport">{items.map(item => <RadixSelect.Item key={item.value} value={'v:' + item.value} disabled={item.disabled} className="ui-select-item" textValue={text(item.label)}>
        <RadixSelect.ItemText>{item.label}</RadixSelect.ItemText><RadixSelect.ItemIndicator className="ui-select-check">✓</RadixSelect.ItemIndicator>
      </RadixSelect.Item>)}</RadixSelect.Viewport>
      <RadixSelect.ScrollDownButton className="ui-select-scroll">⌄</RadixSelect.ScrollDownButton>
    </RadixSelect.Content></RadixSelect.Portal>
  </RadixSelect.Root>;
}
