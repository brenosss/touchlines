import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import type { ReactNode } from "react";

const sizeClass = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-3xl",
  xl: "max-w-4xl",
} as const;

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  size?: keyof typeof sizeClass;
}

/**
 * Project-standard modal built on top of headlessui Dialog.
 * Handles focus trapping, Escape-to-close, backdrop click, and scroll lock.
 *
 * Usage:
 *   <Modal open={open} onClose={onClose} size="lg">
 *     ...content...
 *   </Modal>
 */
export function Modal({ open, onClose, children, size = "lg" }: ModalProps) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      {/* Backdrop */}
      <DialogBackdrop className="fixed inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Centering wrapper */}
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel
          className={`card-arcade rounded-2xl border-glow w-full ${sizeClass[size]} max-h-[90vh] overflow-y-auto`}
        >
          {children}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
