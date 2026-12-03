import { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Pause, Volume2, X } from 'lucide-react';

type Props = { onClose: () => void; onNotice: (message: string) => void };
type Nusach = 'ashkenaz' | 'sefard' | 'edot';

const nusachim: Record<Nusach, { label: string; yad: string; rosh: string; note: string }> = {
  ashkenaz: {
    label: 'אשכנז',
    yad: 'בָּרוּךְ אַתָּה ה׳ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו וְצִוָּנוּ לְהָנִיחַ תְּפִלִּין.',
    rosh: 'בָּרוּךְ אַתָּה ה׳ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו וְצִוָּנוּ עַל מִצְוַת תְּפִלִּין.',
    note: 'במנהג אשכנז מברכים על של יד ועל של ראש. לאחר ברכת על מצות תפילין נוהגים לומר: ברוך שם כבוד מלכותו לעולם ועד.'
  },
  sefard: {
    label: 'ספרד (חסידי)',
    yad: 'בָּרוּךְ אַתָּה ה׳ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו וְצִוָּנוּ לְהָנִיחַ תְּפִלִּין.',
    rosh: 'בָּרוּךְ אַתָּה ה׳ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו וְצִוָּנוּ עַל מִצְוַת תְּפִלִּין.',
    note: 'בקהילות חסידיות רבות הנוהגות נוסח ספרד מברכים גם על של ראש. יש הבדלים בין קהילות ומנהגים.'
  },
  edot: {
    label: 'עדות המזרח',
    yad: 'בָּרוּךְ אַתָּה ה׳ אֱלֹהֵינוּ מֶלֶךְ הָעוֹלָם אֲשֶׁר קִדְּשָׁנוּ בְּמִצְוֹתָיו וְצִוָּנוּ לְהָנִיחַ תְּפִלִּין.',
    rosh: '',
    note: 'במנהג עדות המזרח מברכים ברכה אחת על של יד, ואין מברכים ברכה נוספת על של ראש. מנהגים אישיים וקהילתיים עשויים להשתנות.'
  }
};

function readSavedNusach(): Nusach {
  try {
    const saved = localStorage.getItem('tefillin-nusach');
    if (saved === 'ashkenaz' || saved === 'sefard' || saved === 'edot') return saved;
  } catch {
    // Storage may be unavailable in a restricted browser context; use the safe default.
  }
  return 'ashkenaz';
}

const steps = [
  { title: 'הכנה ובדיקת התפילין', image: '/guide/step-prepare.svg', alt: 'איור של תפילין של יד ושל ראש', body: 'בדוק שהבתים והרצועות שלמים, שהרצועות אינן מסובבות, ושאתה מניח את התפילין על היד הנגדית ליד הכותבת: ימני על יד שמאל, ושמאלי על יד ימין לפי מנהגו.' },
  { title: 'הנחת תפילין של יד', image: '/guide/step-yad.svg', alt: 'איור מיקום בית תפילין של יד על הזרוע', body: 'הנח את הבית על שריר הזרוע, בחלק העליון של הזרוע, כשהוא נוטה לכיוון הלב. לפני ההידוק מברכים את ברכת להניח תפילין.' },
  { title: 'כריכת הרצועה על היד', image: '/guide/step-wrap.svg', alt: 'איור כריכת רצועת התפילין על האמה', body: 'הדק את הרצועה כראוי וכרוך אותה על האמה. סדר הכריכות והמנהג משתנים בין קהילות; פעל לפי מנהג בית אביך או הוראת רבך.' },
  { title: 'הנחת תפילין של ראש', image: '/guide/step-rosh.svg', alt: 'איור מיקום תפילין של ראש', body: 'מקם את הבית במרכז הראש, מעל קו צמיחת השיער, בין העיניים. הקשר צריך להיות מאחורי הראש, באזור העורף העליון. אין להניח על המצח.' },
  { title: 'השלמת הכריכות', image: '/guide/step-fingers.svg', alt: 'איור כריכת רצועת התפילין על כף היד והאצבע', body: 'השלם את הכריכות על כף היד והאצבע לפי מנהגך. הקפד שהרצועות יהיו מונחות בנוחות ולא יכאיבו. לאחר מכן המשך בתפילה.' },
];

export default function TefillinGuide({ onClose, onNotice }: Props) {
  const [step, setStep] = useState(0);
  const [nusach, setNusach] = useState<Nusach>(readSavedNusach);
  const [speaking, setSpeaking] = useState(false);
  const selected = nusachim[nusach];
  const current = steps[step];

  useEffect(() => {
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };
  }, []);

  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) {
      onNotice('הקראת שמע אינה נתמכת במכשיר הזה.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replaceAll('ה׳', 'אדוני'));
    utterance.lang = 'he-IL';
    utterance.rate = 0.82;
    const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith('he'));
    if (voice) utterance.voice = voice;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => { setSpeaking(false); onNotice('לא ניתן להפעיל קול עברי במכשיר. אפשר לקרוא את הברכה בכתב.'); };
    window.speechSynthesis.speak(utterance);
  };

  const stop = () => { window.speechSynthesis?.cancel(); setSpeaking(false); };
  const changeNusach = (value: Nusach) => {
    setNusach(value);
    try { localStorage.setItem('tefillin-nusach', value); } catch { /* Preference remains active for this session. */ }
    stop();
  };

  return <div className="overlay feature-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="modal feature-modal guide-modal" role="dialog" aria-modal="true" aria-label="מדריך הנחת תפילין">
      <button type="button" className="modal-close" onClick={() => { stop(); onClose(); }}><X /></button>
      <div className="modal-icon"><BookOpen /></div>
      <h2>מדריך הנחת תפילין</h2>
      <p>הדרכה חזותית, ברכות והקראה קולית. בחר את נוסח הקהילה שלך.</p>
      <label className="nusach-label">נוסח הברכות
        <select value={nusach} onChange={e => changeNusach(e.target.value as Nusach)}>
          <option value="ashkenaz">אשכנז</option>
          <option value="sefard">ספרד (חסידי)</option>
          <option value="edot">עדות המזרח</option>
        </select>
      </label>
      <div className="guide-progress"><span>שלב {step + 1} מתוך {steps.length}</span><div><i style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div></div>
      <article className="guide-step">
        <img src={current.image} alt={current.alt} />
        <div><h3>{current.title}</h3><p>{current.body}</p></div>
      </article>
      <div className="guide-step-controls">
        <button disabled={step === 0} onClick={() => setStep(value => Math.max(0, value - 1))}><ChevronRight size={17}/> הקודם</button>
        <button disabled={step === steps.length - 1} onClick={() => setStep(value => Math.min(steps.length - 1, value + 1))}>הבא <ChevronLeft size={17}/></button>
      </div>
      <section className="blessings">
        <h3>ברכות התפילין</h3>
        <div className="blessing-card"><div className="blessing-heading"><strong>על תפילין של יד</strong><button onClick={() => speak(selected.yad)}><Volume2 size={16}/> שמע</button></div><p>{selected.yad}</p></div>
        {selected.rosh ? <div className="blessing-card"><div className="blessing-heading"><strong>על תפילין של ראש</strong><button onClick={() => speak(selected.rosh)}><Volume2 size={16}/> שמע</button></div><p>{selected.rosh}</p></div> : <div className="blessing-card"><strong>על תפילין של ראש</strong><p>לפי מנהג זה אין מברכים ברכה נוספת על של ראש.</p></div>}
        {selected.rosh && <div className="blessing-card"><div className="blessing-heading"><strong>לאחר ברכת של ראש</strong><button onClick={() => speak('ברוך שם כבוד מלכותו לעולם ועד')}><Volume2 size={16}/> שמע</button></div><p>בָּרוּךְ שֵׁם כְּבוֹד מַלְכוּתוֹ לְעוֹלָם וָעֶד.</p></div>}
        {selected.note && <div className="guide-halachic-note">{selected.note}</div>}
        {speaking && <button className="stop-audio" onClick={stop}><Pause size={15}/> עצירת הקראה</button>}
        <div className="audio-disclaimer">ההקראה משתמשת בקול העברי המובנה במכשיר (דיבור מסונתז), ולא בהקלטה של בעל קורא. איכות ההגייה תלויה במכשיר.</div>
      </section>
      <div className="guide-footnote">המדריך כללי ואינו מחליף לימוד מעשי מרב או ממדריך. יש הבדלים בפרטי ההנחה ובנוסח בין קהילות; במקרה של ספק יש לנהוג לפי מנהגך ולשאול רב.</div>
    </section>
  </div>;
}
