import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Bell, BellRing, Clock3, X } from 'lucide-react';

type Props = { onClose: () => void; onNotice: (message: string) => void };
const STORAGE_KEY = 'tefillin-reminder-v1';
const NOTIFICATION_ID = 481516;

type SavedReminder = { enabled: boolean; time: string };

function nextOccurrence(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  return next;
}

export default function ReminderPanel({ onClose, onNotice }: Props) {
  const [time, setTime] = useState('08:00');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return;
        const parsed = JSON.parse(saved) as SavedReminder;
        if (!active) return;
        setTime(parsed.time || '08:00');
        if (!parsed.enabled || Capacitor.getPlatform() !== 'android') {
          setEnabled(false);
          return;
        }
        const pending = await LocalNotifications.getPending();
        if (active) setEnabled(pending.notifications.some(item => item.id === NOTIFICATION_ID));
      } catch {
        if (active) setEnabled(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      if (Capacitor.getPlatform() !== 'android') {
        onNotice('תזכורות מתוזמנות זמינות לאחר התקנת גרסת Android של האפליקציה.');
        return;
      }
      const permission = await LocalNotifications.checkPermissions();
      const granted = permission.display === 'granted'
        ? permission
        : await LocalNotifications.requestPermissions();
      if (granted.display !== 'granted') {
        onNotice('כדי לקבל תזכורות יש לאשר התראות בהגדרות המכשיר.');
        setBusy(false);
        return;
      }
      await LocalNotifications.createChannel({
        id: 'tefillin-reminders',
        name: 'תזכורות תפילין',
        description: 'תזכורת יומית אישית להנחת תפילין',
        importance: 4,
        vibration: true,
      });

      // Android 12+ may require a separate special-access permission for exact alarms.
      // If the user declines it, Android can still deliver the reminder inexactly.
      let exactAlarmGranted = true;
      const exactSetting = await LocalNotifications.checkExactNotificationSetting();
      if (exactSetting.exact_alarm !== 'granted') {
        const changedSetting = await LocalNotifications.changeExactNotificationSetting();
        exactAlarmGranted = changedSetting.exact_alarm === 'granted';
      }

      await LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
      await LocalNotifications.schedule({ notifications: [{
        id: NOTIFICATION_ID,
        title: 'תפילין בדרך – זמן להניח תפילין',
        body: 'קח רגע למצווה: בדוק שיש לך תפילין והנח אותן לפי מנהגך.',
        // Capacitor Local Notifications accepts either `at` + `repeats`, or `every`.
        // Using both `at` and `every` is invalid; `at` + `repeats` preserves the chosen clock time.
        schedule: { at: nextOccurrence(time), repeats: true, allowWhileIdle: true },
        isExactNotification: exactAlarmGranted,
        channelId: 'tefillin-reminders',
        extra: { feature: 'daily-tefillin-reminder' },
      }] });
      const value: SavedReminder = { enabled: true, time };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      setEnabled(true);
      onNotice(exactAlarmGranted
        ? `התזכורת היומית נקבעה לשעה ${time}.`
        : `התזכורת הופעלה לשעה ${time}, אך ללא הרשאת התראות מדויקות Android עשוי לאחר מעט.`);
    } catch {
      onNotice('לא ניתן לתזמן התראות בסביבה הזו. תזכורות מתוזמנות זמינות בגרסת Android לאחר התקנת התוסף והרשאת התראות.');
    } finally { setBusy(false); }
  };

  const disable = async () => {
    setBusy(true);
    try {
      if (Capacitor.getPlatform() !== 'android') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled: false, time } satisfies SavedReminder));
        setEnabled(false);
        onNotice('ההגדרה המקומית בוטלה.');
        return;
      }
      await LocalNotifications.cancel({ notifications: [{ id: NOTIFICATION_ID }] });
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled: false, time } satisfies SavedReminder));
      setEnabled(false);
      onNotice('התזכורת היומית בוטלה.');
    } catch {
      onNotice('לא ניתן לבטל את ההתראה במכשיר הזה.');
    } finally { setBusy(false); }
  };

  return <div className="overlay feature-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="modal feature-modal reminder-modal" role="dialog" aria-modal="true" aria-label="תזכורת להנחת תפילין">
      <button type="button" className="modal-close" onClick={onClose}><X /></button>
      <div className="modal-icon"><BellRing /></div>
      <h2>תזכורת להנחת תפילין</h2>
      <p>קבע תזכורת יומית בשעה שנוחה לך. ההתראה תופיע גם כשהאפליקציה סגורה, במכשירי Android לאחר מתן הרשאה.</p>
      <div className="reminder-preview"><Bell size={18}/><div><strong>זמן לעצור ולהניח תפילין</strong><span>תזכורת יומית אישית</span></div><strong className="reminder-time">{time}</strong></div>
      <label className="reminder-time-label">שעת התזכורת
        <input type="time" value={time} onChange={e => setTime(e.target.value)} />
      </label>
      <div className="reminder-note"><Clock3 size={16}/> מומלץ לבחור שעה שבה אתה בדרך כלל פנוי להנחה. יש להקפיד להניח תפילין בזמן המותר לפי ההלכה.</div>
      <button className="submit-btn" disabled={busy} onClick={() => void save()}>{busy ? 'שומר...' : enabled ? 'עדכון התזכורת' : 'הפעלת תזכורת יומית'}</button>
      {enabled && <button className="reminder-disable" disabled={busy} onClick={() => void disable()}>ביטול התזכורת</button>}
    </section>
  </div>;
}
