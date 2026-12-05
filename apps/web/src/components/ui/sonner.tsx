"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Put <Toaster /> once in the root layout, then call toast() anywhere. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-center"
      theme="system"
      richColors
      closeButton
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
