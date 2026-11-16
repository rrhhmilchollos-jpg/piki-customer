import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { joinTranslator, type JoinLanguage, type JoinTranslator } from "./messages";

type NotificationMessage = { title: string; description?: string };
type NotificationKind = "error" | "success";
type Notification = {
  id: string | number;
  kind: NotificationKind;
  renderMessage: (t: JoinTranslator) => NotificationMessage;
  expiresAt: number;
};
const NOTIFICATION_DURATION_MS = 4_000;

/** Translate live toasts in place; never recreate a dismissed/expired toast. */
export function useJoinNotifications(language: JoinLanguage, currentTranslator: () => JoinTranslator) {
  const active = useRef<Notification[]>([]);
  const remove = useCallback((notification: Notification) => {
    active.current = active.current.filter(candidate => candidate !== notification);
  }, []);

  const notify = useCallback((kind: NotificationKind, renderMessage: Notification["renderMessage"]) => {
    active.current = active.current.filter(notification => notification.expiresAt > Date.now());
    const message = renderMessage(currentTranslator());
    const notification: Notification = { id: "", kind, renderMessage, expiresAt: Date.now() + NOTIFICATION_DURATION_MS };
    notification.id = toast[kind](message.title, {
      ...(message.description ? { description: message.description } : {}),
      duration: NOTIFICATION_DURATION_MS,
      onDismiss: () => remove(notification),
      onAutoClose: () => remove(notification),
    });
    active.current.push(notification);
  }, [currentTranslator, remove]);

  useEffect(() => {
    active.current = active.current.filter(notification => notification.expiresAt > Date.now());
    for (const notification of active.current) {
      const message = notification.renderMessage(joinTranslator(language));
      toast[notification.kind](message.title, {
        id: notification.id,
        ...(message.description ? { description: message.description } : {}),
        duration: notification.expiresAt - Date.now(),
        onDismiss: () => remove(notification),
        onAutoClose: () => remove(notification),
      });
    }
  }, [language, remove]);

  return notify;
}
