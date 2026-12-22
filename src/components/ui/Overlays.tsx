import { Dialog as D, AlertDialog as A, Popover as P, Tooltip as T, DropdownMenu as M, Toast as N } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Button } from './Primitives';
/** Modal content with a focus trap, Escape dismissal, title and focus restoration. */
export function Dialog({ trigger, title, description, children, container, size='default', ...props }: ComponentProps<typeof D.Root> & {trigger:ReactNode;title:string;description?:string;children:ReactNode;container?:HTMLElement|null;size?:'default'|'wide'}) {
  const descriptionId=useId();
  // container: render inside a positioned element (e.g. an editor) instead of the page body.
  return <D.Root {...props}><D.Trigger asChild>{trigger}</D.Trigger><D.Portal container={container ?? undefined}><D.Overlay className="ui-overlay"/><D.Content className={size==='wide'?'ui-dialog ui-dialog-wide':'ui-dialog'} aria-describedby={description?descriptionId:undefined}><D.Title>{title}</D.Title>{description&&<D.Description id={descriptionId}>{description}</D.Description>}<div className="ui-dialog-body">{children}</div><D.Close asChild><Button variant="quiet" className="ui-overlay-close" aria-label="Close dialog">×</Button></D.Close></D.Content></D.Portal></D.Root>;
}
/** Confirmation for consequential actions. Cancel receives initial focus. */
export function ConfirmDialog({ trigger, title, description, confirmLabel='Confirm', onConfirm, ...props }: ComponentProps<typeof A.Root> & {trigger:ReactNode;title:string;description:string;confirmLabel?:string;onConfirm:()=>void}) {
  return <A.Root {...props}><A.Trigger asChild>{trigger}</A.Trigger><A.Portal><A.Overlay className="ui-overlay"/><A.Content className="ui-dialog"><A.Title>{title}</A.Title><A.Description>{description}</A.Description><div className="ui-actions"><A.Cancel asChild><Button>Cancel</Button></A.Cancel><A.Action asChild><Button variant="danger" onClick={onConfirm}>{confirmLabel}</Button></A.Action></div></A.Content></A.Portal></A.Root>;
}
/** Small nonmodal controls anchored to a trigger. Use Dialog for long forms. */
export function Popover({ trigger, label, children, ...props }: ComponentProps<typeof P.Root> & {trigger:ReactNode;label:string;children:ReactNode}) {
  return <P.Root {...props}><P.Trigger asChild>{trigger}</P.Trigger><P.Portal><P.Content className="ui-popover" sideOffset={8} collisionPadding={12} aria-label={label}>{children}<P.Close asChild><Button variant="quiet" aria-label="Close popover">Close</Button></P.Close><P.Arrow className="ui-popover-arrow"/></P.Content></P.Portal></P.Root>;
}
/** Supplementary text available on focus and hover. Never put essential instructions only here. */
export function Tooltip({ children, content, side, ...props }: ComponentProps<typeof T.Root> & {children:ReactNode;content:ReactNode;side?:'top'|'right'|'bottom'|'left'}) {
  return <T.Provider delayDuration={250}><T.Root {...props}><T.Trigger asChild>{children}</T.Trigger><T.Portal><T.Content className="ui-tooltip" side={side} sideOffset={7} collisionPadding={12}>{content}<T.Arrow/></T.Content></T.Portal></T.Root></T.Provider>;
}
export type MenuAction = {label:string;onSelect?:()=>void;disabled?:boolean;danger?:boolean;shortcut?:string};
/** A contextual list of actions. Selection belongs in Select, not in an action menu. */
export function DropdownMenu({ trigger, items, label }: {trigger:ReactNode;items:MenuAction[];label:string}) {
  return <M.Root><M.Trigger asChild>{trigger}</M.Trigger><M.Portal><M.Content className="ui-menu" aria-label={label} sideOffset={6} collisionPadding={12}>{items.map(item=><M.Item key={item.label} className={`ui-menu-item ${item.danger?'ui-error':''}`} disabled={item.disabled} onSelect={item.onSelect}>{item.label}{item.shortcut&&<kbd>{item.shortcut}</kbd>}</M.Item>)}</M.Content></M.Portal></M.Root>;
}
/** Mount once around notifications. F8 moves focus to the toast region. */
export function ToastProvider({children}:{children:ReactNode}) {
  return <N.Provider duration={6000}>{children}<N.Viewport className="ui-toast-viewport"/></N.Provider>;
}
/** Short, nonblocking feedback. Persistent errors belong near their controls. */
export function Toast({ title, description, ...props }: ComponentProps<typeof N.Root> & {title:string;description?:string}) {
  return <N.Root {...props} className="ui-toast"><N.Title>{title}</N.Title>{description&&<N.Description>{description}</N.Description>}<N.Close asChild><Button variant="quiet" aria-label="Dismiss notification">×</Button></N.Close></N.Root>;
}
