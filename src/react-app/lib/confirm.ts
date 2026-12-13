// In-app confirm dialog (window.confirm is unreliable in home-screen apps). Rendered by ConfirmHost.
import { create } from 'zustand'

interface Ask { message: string; confirmLabel: string; danger: boolean; resolve: (ok: boolean) => void }
export const useConfirm = create<{ ask: Ask | null }>(() => ({ ask: null }))

export function confirmDialog(message: string, opts: { confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) =>
    useConfirm.setState({ ask: { message, confirmLabel: opts.confirmLabel ?? 'OK', danger: opts.danger ?? false, resolve } }),
  )
}
