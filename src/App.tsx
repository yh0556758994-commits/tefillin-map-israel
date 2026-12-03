import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Geolocation } from '@capacitor/geolocation';
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { EmailOtpType } from '@supabase/supabase-js';
import {
  Search, LocateFixed, Plus, Navigation, MapPin, Clock3, ShieldCheck,
  List, Map as MapIcon, X, Send, Filter,
  ExternalLink, CheckCircle2, AlertCircle, LogIn, LogOut, Shield, ClipboardCheck, BookOpen, Bell
} from 'lucide-react';
import { hasSupabase, supabase } from './lib/supabase';
import ReminderPanel from './components/ReminderPanel';
import TefillinGuide from './components/TefillinGuide';

type Station = {
  id: string; name: string; city: string; address: string; lat: number; lng: number;
  kind: string; hasTefillin: boolean; hours: string; notes: string;
  status: 'approved' | 'pending'; verified_at?: string | null;
};

type Coordinates = [number, number];

type StationReport = {
  id: string; station_id: string; reporter_id: string | null; report_type: string;
  details: string; status: 'open' | 'reviewing' | 'resolved' | 'dismissed'; created_at: string;
};

function distanceKm(a: Coordinates, b: Coordinates) {
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const safeH = Math.min(1, Math.max(0, h));
  return 6371 * 2 * Math.atan2(Math.sqrt(safeH), Math.sqrt(1 - safeH));
}

function formatDistance(km: number) {
  if (km < 1) return `${Math.round(km * 1000)} מ׳ ממך`;
  return `${km.toFixed(km < 10 ? 1 : 0)} ק״מ ממך`;
}

const demoStations: Station[] = [
  {id:'demo-1',name:'עמדת תפילין – מרכז העיר',city:'ירושלים',address:'רחוב יפו, ירושלים',lat:31.7807,lng:35.2207,kind:'מרחב ציבורי',hasTefillin:true,hours:'במהלך היום',notes:'דוגמת נתונים להמחשה בלבד. יש לאמת את המיקום לפני הגעה.',status:'approved'},
  {id:'demo-2',name:'עמדת תפילין – התחנה המרכזית',city:'ירושלים',address:'תחנה מרכזית, ירושלים',lat:31.7892,lng:35.2035,kind:'תחבורה',hasTefillin:true,hours:'לפי שעות המקום',notes:'דוגמת נתונים להמחשה בלבד.',status:'approved'},
  {id:'demo-3',name:'עמדת תפילין – מרכז מסחרי',city:'בית שמש',address:'מרכז מסחרי, בית שמש',lat:31.7478,lng:34.9885,kind:'מרכז מסחרי',hasTefillin:false,hours:'לא ידוע',notes:'דוגמת נתונים להמחשה בלבד. מומלץ להביא תפילין.',status:'approved'},
  {id:'demo-4',name:'עמדת תפילין – טיילת',city:'תל אביב-יפו',address:'טיילת תל אביב, תל אביב-יפו',lat:32.0736,lng:34.7662,kind:'מרחב ציבורי',hasTefillin:true,hours:'לא ידוע',notes:'דוגמת נתונים להמחשה בלבד.',status:'approved'},
  {id:'demo-5',name:'עמדת תפילין – אזור מרכזי',city:'בני ברק',address:'רחוב רבי עקיבא, בני ברק',lat:32.0854,lng:34.8343,kind:'בית כנסת',hasTefillin:true,hours:'בשעות הפעילות',notes:'דוגמת נתונים להמחשה בלבד.',status:'approved'}
];

const pin = (active:boolean) => L.divIcon({
  className:'custom-pin',
  html:`<div class="pin ${active?'pin-active':''}"><span>✡</span></div>`,
  iconSize:[34,42], iconAnchor:[17,38], popupAnchor:[0,-35]
});

function Recenter({center}:{center:Coordinates|null}) {
  const map = useMap();
  useEffect(()=>{ if(center) map.flyTo(center, 13, {duration:1.1}); },[center,map]);
  return null;
}

function BookOpenIcon(){return <BookOpen size={16}/>;}
function BellIcon(){return <Bell size={16}/>;}

export default function App() {
  // Never show illustrative locations while a real database is configured.
  const [stations,setStations] = useState<Station[]>(hasSupabase ? [] : demoStations);
  const [dataLoading,setDataLoading] = useState(hasSupabase);
  const [dataError,setDataError] = useState('');
  const [selected,setSelected] = useState<Station|null>(null);
  const [query,setQuery] = useState('');
  const [city,setCity] = useState('הכל');
  const [onlyAvailable,setOnlyAvailable] = useState(false);
  const [view,setView] = useState<'map'|'list'>('map');
  const [center,setCenter] = useState<Coordinates|null>(null);
  const [userPosition,setUserPosition] = useState<Coordinates|null>(null);
  const [locating,setLocating] = useState(false);
  const [showAdd,setShowAdd] = useState(false);
  const [showAuth,setShowAuth] = useState(false);
  const [showReport,setShowReport] = useState(false);
  const [reportForm,setReportForm] = useState({type:'no_tefillin',details:''});
  const [userEmail,setUserEmail] = useState('');
  const [userId,setUserId] = useState('');
  const [isStaff,setIsStaff] = useState(false);
  const [showAdmin,setShowAdmin] = useState(false);
  const [showReminder,setShowReminder] = useState(false);
  const [showGuide,setShowGuide] = useState(false);
  const [tileProvider,setTileProvider] = useState<'carto'|'osm'>('carto');
  const [mapError,setMapError] = useState(false);
  const [adminTab,setAdminTab] = useState<'stations'|'reports'>('stations');
  const [pendingStations,setPendingStations] = useState<Station[]>([]);
  const [adminReports,setAdminReports] = useState<StationReport[]>([]);
  const [adminLoading,setAdminLoading] = useState(false);
  const [email,setEmail] = useState('');
  const [authMessage,setAuthMessage] = useState('');
  const [notice,setNotice] = useState('');
  const [form,setForm] = useState({name:'',city:'',address:'',lat:'',lng:'',kind:'מרחב ציבורי',hasTefillin:true,hours:'',notes:''});

  useEffect(()=>{
    if(!supabase) return;
    let active = true;
    setDataLoading(true);
    supabase.from('stations').select('*').eq('status','approved').order('updated_at', {ascending:false}).then(({data,error})=>{
      if(!active) return;
      if(error) setDataError('לא הצלחנו לטעון את המאגר. בדקו את החיבור ונסו לרענן.');
      else { setStations((data ?? []) as Station[]); setDataError(''); }
      setDataLoading(false);
    });
    supabase.auth.getUser().then(({data})=>{setUserEmail(data.user?.email ?? '');setUserId(data.user?.id ?? '');});
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,session)=>{setUserEmail(session?.user?.email ?? '');setUserId(session?.user?.id ?? '');});
    return ()=>{ active = false; subscription.unsubscribe(); };
  },[]);

  // Complete Supabase PKCE magic-link sign-in after Android opens the app's custom URL.
  useEffect(()=>{
    if(!supabase || !Capacitor.isNativePlatform()) return;
    const client = supabase;
    let active = true;
    let removeListener: (()=>void) | undefined;
    const handledUrls = new Set<string>();

    const consumeAuthUrl = async (rawUrl:string) => {
      if(!active || handledUrls.has(rawUrl)) return;
      handledUrls.add(rawUrl);
      try {
        const callback = new URL(rawUrl);
        if(callback.protocol !== 'org.tefillinbderech.app:' || callback.hostname !== 'login-callback') return;

        const fragment = new URLSearchParams(callback.hash.replace(/^#/,''));
        const code = callback.searchParams.get('code') || fragment.get('code');
        if(code){
          const {error} = await client.auth.exchangeCodeForSession(code);
          if(active) setNotice(error ? 'קישור ההתחברות לא אומת או שפג תוקפו. בקש קישור חדש.' : 'ההתחברות הושלמה בהצלחה.');
          return;
        }

        const tokenHash = callback.searchParams.get('token_hash') || fragment.get('token_hash');
        const rawType = callback.searchParams.get('type') || fragment.get('type');
        const validTypes: EmailOtpType[] = ['signup','invite','magiclink','recovery','email_change','email'];
        if(tokenHash && rawType && validTypes.includes(rawType as EmailOtpType)){
          const {error} = await client.auth.verifyOtp({token_hash:tokenHash,type:rawType as EmailOtpType});
          if(active) setNotice(error ? 'קישור ההתחברות לא אומת או שפג תוקפו. בקש קישור חדש.' : 'ההתחברות הושלמה בהצלחה.');
          return;
        }

        const accessToken = fragment.get('access_token');
        const refreshToken = fragment.get('refresh_token');
        if(accessToken && refreshToken){
          const {error} = await client.auth.setSession({access_token:accessToken,refresh_token:refreshToken});
          if(active) setNotice(error ? 'לא ניתן להשלים את ההתחברות. בקש קישור חדש.' : 'ההתחברות הושלמה בהצלחה.');
        }
      } catch {
        if(active) setNotice('לא ניתן לפתוח את קישור ההתחברות. נסה לבקש קישור חדש.');
      }
    };

    void (async()=>{
      try {
        const listener = await NativeApp.addListener('appUrlOpen', ({url})=>{ void consumeAuthUrl(url); });
        if(!active){ void listener.remove(); return; }
        removeListener = ()=>{ void listener.remove(); };
        const launch = await NativeApp.getLaunchUrl();
        if(launch?.url) await consumeAuthUrl(launch.url);
      } catch {
        if(active) setNotice('לא ניתן להפעיל קבלת קישורי התחברות במכשיר הזה.');
      }
    })();

    return ()=>{ active = false; removeListener?.(); };
  },[]);

  useEffect(()=>{
    if(!supabase || !userId){setIsStaff(false);return;}
    let active=true;
    supabase.from('user_roles').select('role').eq('user_id',userId).maybeSingle().then(({data,error})=>{
      if(active) setIsStaff(!error && (data?.role==='admin' || data?.role==='moderator'));
    });
    return ()=>{active=false;};
  },[userId]);

  const loadAdminData = async()=>{
    if(!supabase || !isStaff)return;
    setAdminLoading(true);
    const [stationsResult,reportsResult]=await Promise.all([
      supabase.from('stations').select('*').in('status',['pending','needs_review']).order('created_at',{ascending:true}),
      supabase.from('station_reports').select('*').in('status',['open','reviewing']).order('created_at',{ascending:true})
    ]);
    if(stationsResult.error || reportsResult.error){
      setNotice('לא ניתן לטעון את נתוני הניהול. בדקו את הרשאות Supabase.');
    }else{
      setPendingStations((stationsResult.data ?? []) as Station[]);
      setAdminReports((reportsResult.data ?? []) as StationReport[]);
    }
    setAdminLoading(false);
  };

  useEffect(()=>{if(showAdmin && isStaff) void loadAdminData();},[showAdmin,isStaff]);

  const moderateStation = async(station:Station,status:'approved'|'rejected')=>{
    if(!supabase || !isStaff || !userId)return;
    const {error}=await supabase.from('stations').update({
      status, verified_at:status==='approved'?new Date().toISOString():null, verified_by:userId
    }).eq('id',station.id);
    if(error){setNotice('לא ניתן לעדכן את העמדה. בדקו הרשאות ונסו שוב.');return;}
    setPendingStations(items=>items.filter(item=>item.id!==station.id));
    if(status==='approved'){
      const {data}=await supabase.from('stations').select('*').eq('status','approved').order('updated_at',{ascending:false});
      if(data)setStations(data as Station[]);
    }
    setNotice(status==='approved'?'העמדה אושרה והתווספה למפה.':'העמדה נדחתה.');
  };

  const updateReport = async(report:StationReport,status:'reviewing'|'resolved'|'dismissed')=>{
    if(!supabase || !isStaff)return;
    const {error}=await supabase.from('station_reports').update({status}).eq('id',report.id);
    if(error){setNotice('לא ניתן לעדכן את הדיווח. בדקו הרשאות ונסו שוב.');return;}
    setAdminReports(items=>status==='reviewing'?items.map(item=>item.id===report.id?{...item,status}:item):items.filter(item=>item.id!==report.id));
    setNotice(status==='resolved'?'הדיווח סומן כטופל.':status==='dismissed'?'הדיווח נסגר ללא טיפול.':'הדיווח הועבר לבדיקה.');
  };

  const filtered = useMemo(()=>{
    const matches = stations.filter(s=>{
      const text = `${s.name} ${s.city} ${s.address} ${s.kind}`.toLowerCase();
      return (city==='הכל'||s.city===city) && (!onlyAvailable||s.hasTefillin) && text.includes(query.toLowerCase());
    });
    if(userPosition) matches.sort((a,b)=>distanceKm(userPosition,[a.lat,a.lng])-distanceKm(userPosition,[b.lat,b.lng]));
    return matches;
  },[stations,city,onlyAvailable,query,userPosition]);

  const handleTileError = () => {
    if(tileProvider==='carto'){ setTileProvider('osm'); setMapError(false); }
    else setMapError(true);
  };

  const locate = async () => {
    setLocating(true);
    try {
      const p = await Geolocation.getCurrentPosition({enableHighAccuracy:true,timeout:10000});
      const pos:Coordinates=[p.coords.latitude,p.coords.longitude];
      setUserPosition(pos); setCenter(pos); setLocating(false); setNotice('המיקום שלך עודכן. העמדות ברשימה מסודרות כעת לפי קרבה.');
    } catch {
      setLocating(false);setNotice('לא ניתן לקבל מיקום. יש לאשר הרשאת מיקום בהגדרות המכשיר.');
    }
  };

  const useCurrentLocationForForm = async () => {
    try {
      const p = await Geolocation.getCurrentPosition({enableHighAccuracy:true,timeout:10000});
      const pos:Coordinates=[p.coords.latitude,p.coords.longitude];
      setUserPosition(pos);
      setForm(f=>({...f,lat:p.coords.latitude.toFixed(6),lng:p.coords.longitude.toFixed(6)}));
      setNotice('קואורדינטות המיקום נוספו לטופס.');
    } catch {setNotice('לא ניתן לקבל מיקום. יש לאשר הרשאת מיקום בהגדרות המכשיר.');}
  };

  const directions = (s:Station) => {
    const url=`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=walking`;
    window.open(url,'_blank','noopener,noreferrer');
  };

  const addStation = async (e:React.FormEvent) => {
    e.preventDefault();
    if(hasSupabase && !userEmail){
      setShowAdd(false); setShowAuth(true); setNotice('יש להתחבר לפני שליחת עמדה לבדיקה.'); return;
    }
    const lat=Number(form.lat), lng=Number(form.lng);
    if(!form.name||!form.city||!form.address||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){
      setNotice('יש למלא שם, עיר, כתובת וקואורדינטות תקינות.'); return;
    }
    const payload={name:form.name,city:form.city,address:form.address,lat,lng,kind:form.kind,hasTefillin:form.hasTefillin,hours:form.hours||'לא ידוע',notes:form.notes,status:'pending'};
    if(supabase && userEmail){
      const {error}=await supabase.from('stations').insert({...payload,created_by:(await supabase.auth.getUser()).data.user?.id});
      if(error){setNotice('לא ניתן לשלוח כרגע: '+error.message);return;}
      setNotice('העמדה נשלחה לבדיקה ותפורסם לאחר אישור.');
    } else {
      setNotice('מצב הדגמה: הטופס נבדק אך לא נשמר בשרת. להגשה אמיתית יש להגדיר Supabase ולהתחבר.');
    }
    setShowAdd(false);
    setForm({name:'',city:'',address:'',lat:'',lng:'',kind:'מרחב ציבורי',hasTefillin:true,hours:'',notes:''});
  };

  const sendReport = async (e:React.FormEvent) => {
    e.preventDefault();
    if(!selected || !supabase){setNotice('דיווחים יישמרו לאחר חיבור מערכת הנתונים.');setShowReport(false);return;}
    const {data:{user}} = await supabase.auth.getUser();
    if(!user){setShowReport(false);setShowAuth(true);return;}
    const {error} = await supabase.from('station_reports').insert({
      station_id:selected.id, reporter_id:user.id, report_type:reportForm.type, details:reportForm.details.trim()
    });
    if(error){setNotice('לא ניתן לשלוח את הדיווח כרגע: '+error.message);return;}
    setShowReport(false);setReportForm({type:'no_tefillin',details:''});
    setNotice('תודה! הדיווח נשלח לבדיקה.');
  };

  const sendMagicLink = async (e:React.FormEvent) => {
    e.preventDefault();
    if(!supabase){setAuthMessage('התחברות תופעל לאחר חיבור פרויקט Supabase.');return;}
    const nativeRedirect = 'org.tefillinbderech.app://login-callback';
    // Keep the native callback scheme on Android even if a web redirect is configured in CI.
    const redirectTo = Capacitor.isNativePlatform() ? nativeRedirect : (import.meta.env.VITE_AUTH_REDIRECT_URL || window.location.origin);
    const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:redirectTo}});
    setAuthMessage(error?error.message:'נשלח אליך קישור התחברות למייל.');
  };
  const logout = async()=>{await supabase?.auth.signOut();};

  return <div className="app-shell" dir="rtl">
    <header className="topbar">
      <div className="brand"><div className="brand-mark">ת</div><div><strong>תפילין בדרך</strong><small>מוצאים מקום להניח תפילין</small></div></div>
      <div className="top-actions">
        <span className="desktop-tag"><ShieldCheck size={15}/> מאגר קהילתי</span>
        <button className="ghost-btn feature-header-btn" onClick={()=>setShowGuide(true)}><BookOpenIcon/> הדרכה</button>
        <button className="ghost-btn feature-header-btn" onClick={()=>setShowReminder(true)}><BellIcon/> תזכורת</button>
        {isStaff&&<button className="ghost-btn admin-open-btn" onClick={()=>setShowAdmin(true)}><Shield size={16}/> ניהול</button>}
        {userEmail?<button className="ghost-btn" onClick={logout}><LogOut size={17}/> יציאה</button>:<button className="ghost-btn" onClick={()=>setShowAuth(true)}><LogIn size={17}/> התחברות</button>}
        <button className="primary-btn" onClick={()=>setShowAdd(true)}><Plus size={17}/> הוספת עמדה</button>
      </div>
    </header>

    <main className="layout">
      <aside className="sidebar">
        <div className="intro"><div className="eyebrow">מפת עמדות ארצית</div><h1>מוצאים תפילין.<br/><span>בכל מקום בארץ.</span></h1><p>אתרו עמדה קרובה, בדקו פרטים ונווטו אליה בקלות.</p></div>
        <div className="quick-features"><button onClick={()=>setShowGuide(true)}><BookOpenIcon/> מדריך הנחת תפילין</button><button onClick={()=>setShowReminder(true)}><BellIcon/> תזכורת יומית</button></div>
        {!hasSupabase&&<div className="demo-notice">מצב הדגמה · הנקודות המוצגות אינן עמדות מאומתות</div>}
        <div className="searchbox"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="חיפוש עיר, כתובת או עמדה..."/>{query&&<button onClick={()=>setQuery('')}><X size={16}/></button>}</div>
        <div className="filter-row"><label><Filter size={16}/> סינון</label><select value={city} onChange={e=>setCity(e.target.value)}><option>הכל</option>{Array.from(new Set(stations.map(s=>s.city))).sort().map(c=><option key={c}>{c}</option>)}</select></div>
        <button className={`availability-toggle ${onlyAvailable?'checked':''}`} onClick={()=>setOnlyAvailable(!onlyAvailable)}><span className="toggle-dot"/><span>רק עמדות עם תפילין במקום</span></button>
        <div className="results-head"><strong>{dataLoading?'טוען מאגר...':`${filtered.length} עמדות`}</strong><div className="view-switch"><button className={view==='map'?'active':''} onClick={()=>setView('map')} aria-label="מפה"><MapIcon size={17}/></button><button className={view==='list'?'active':''} onClick={()=>setView('list')} aria-label="רשימה"><List size={17}/></button></div></div>
        <div className="station-list">
          {filtered.map(s=><button key={s.id} className={`station-row ${selected?.id===s.id?'selected':''}`} onClick={()=>{setSelected(s);setCenter([s.lat,s.lng]);setView('map');}}>
            <div className="station-icon"><MapPin size={19}/></div><div className="station-copy"><strong>{s.name}</strong><span>{s.city} · {s.address}</span><small>{s.hasTefillin?'תפילין במקום':'מומלץ להביא תפילין'} · {s.hours}{userPosition?` · ${formatDistance(distanceKm(userPosition,[s.lat,s.lng]))}`:''}</small></div><span className="chevron">‹</span>
          </button>)}
          {!dataLoading&&!filtered.length&&<div className="empty"><MapPin size={25}/><strong>{dataError?'המאגר אינו זמין כרגע':(hasSupabase?'עדיין אין עמדות מאושרות':'לא נמצאו עמדות')}</strong><span>{dataError|| (hasSupabase?'אפשר להיות הראשונים להציע עמדה. כל הצעה תיבדק לפני פרסום.':'נסו לשנות את החיפוש או להוסיף עמדה חדשה.')}</span></div>}
        </div>
        <div className="sidebar-foot"><ShieldCheck size={15}/> עזרו לנו לשמור על מידע אמין ועדכני</div>
      </aside>

      <section className={`map-area ${view==='list'?'list-mode':''}`}>
        <div className="map-toolbar"><div><span className="live-dot"/><strong>מפת ישראל</strong><small> · {filtered.length} תוצאות</small></div><button className="locate-btn" onClick={locate} disabled={locating}><LocateFixed size={17}/>{locating?'מאתר...':'המיקום שלי'}</button></div>
        {view==='map'?<MapContainer key={view} center={[31.9,34.9]} zoom={8} scrollWheelZoom className="map" preferCanvas>
          <Recenter center={center}/>
          <TileLayer key={tileProvider} attribution={tileProvider==='carto'?'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>':'&copy; OpenStreetMap contributors'} url={tileProvider==='carto'?'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png':'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} eventHandlers={{tileerror:handleTileError,load:()=>setMapError(false)}}/>
          {mapError&&<div className="map-error" role="status">לא הצלחנו לטעון את אריחי המפה. בדקו חיבור לאינטרנט ונסו שוב. <button onClick={()=>{setMapError(false);setTileProvider(tileProvider==='carto'?'osm':'carto')}}>נסה שוב</button></div>}
          {userPosition&&<CircleMarker center={userPosition} radius={9} pathOptions={{color:'#fff',weight:3,fillColor:'#2685d8',fillOpacity:1}}/>}
          {filtered.map(s=><Marker key={s.id} position={[s.lat,s.lng]} icon={pin(selected?.id===s.id)} eventHandlers={{click:()=>setSelected(s)}}>
            <Popup><strong>{s.name}</strong><br/>{s.city}<br/><button className="popup-link" onClick={()=>directions(s)}>נווט לעמדה</button></Popup>
          </Marker>)}
        </MapContainer>:<div className="mobile-list">{filtered.map(s=><button className="mobile-card" key={s.id} onClick={()=>{setSelected(s);setCenter([s.lat,s.lng]);setView('map')}}><strong>{s.name}</strong><span>{s.city} · {s.address}</span><small>{s.hasTefillin?'תפילין במקום':'יש להביא תפילין'}{userPosition?` · ${formatDistance(distanceKm(userPosition,[s.lat,s.lng]))}`:''}</small></button>)}{!filtered.length&&<div className="empty"><MapPin size={25}/><strong>{dataLoading?'טוען מאגר...':(hasSupabase?'אין עמדות להצגה':'לא נמצאו עמדות')}</strong><span>{dataError||'אפשר לשנות את החיפוש או להוסיף עמדה חדשה.'}</span></div>}</div>}
        {selected&&view==='map'&&<div className="detail-card">
          <button className="close-detail" onClick={()=>setSelected(null)}><X size={17}/></button>
          <div className="detail-kicker"><span className="live-dot"/> פרטי העמדה</div><h2>{selected.name}</h2><p className="detail-address"><MapPin size={15}/>{selected.address}, {selected.city}</p>
          <div className="detail-meta"><span><Clock3 size={15}/>{selected.hours}</span><span className={selected.hasTefillin?'good':''}><CheckCircle2 size={15}/>{selected.hasTefillin?'תפילין במקום':'מומלץ להביא תפילין'}</span></div>
          {userPosition&&<p className="detail-distance">{formatDistance(distanceKm(userPosition,[selected.lat,selected.lng]))}</p>}
          {selected.notes&&<p className="detail-notes">{selected.notes}</p>}
          <button className="navigate-btn" onClick={()=>directions(selected)}><Navigation size={18}/> ניווט לעמדה <ExternalLink size={14}/></button>
          <button className="report-link" onClick={()=>{if(!userEmail){setShowAuth(true);return;}setShowReport(true)}}><AlertCircle size={15}/> דיווח על מידע שגוי</button>
        </div>}
        <div className="map-legend"><span><i className="legend-pin"/> {hasSupabase?'עמדה מאושרת במאגר':'נקודת הדגמה בלבד'}</span>{userPosition&&<span><i className="legend-user"/> המיקום שלך</span>}</div>
      </section>
    </main>

    <footer className="footer"><span>תפילין בדרך © 2026</span><span>המידע הקהילתי עשוי להשתנות — מומלץ לוודא לפני ההגעה.</span><span>{dataError?'שגיאת חיבור':(hasSupabase?'מאגר קהילתי':'מצב הדגמה')}</span></footer>

    {notice&&<div className="toast" role="status"><span>{notice}</span><button onClick={()=>setNotice('')}><X size={16}/></button></div>}

    {showAdd&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAdd(false)}}><form className="modal" onSubmit={addStation}>
      <button type="button" className="modal-close" onClick={()=>setShowAdd(false)}><X/></button><div className="modal-icon"><Plus/></div><h2>הוספת עמדת תפילין</h2><p>העמדה תיבדק לפני שתופיע במפה הציבורית.</p>
      {!userEmail&&hasSupabase&&<div className="inline-warning">כדי לשלוח עמדה יש להתחבר תחילה.</div>}
      <div className="form-grid"><label>שם העמדה<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="לדוגמה: עמדת תפילין בקניון"/></label><label>עיר<input required value={form.city} onChange={e=>setForm({...form,city:e.target.value})} placeholder="עיר"/></label><label className="wide">כתובת מלאה<input required value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="רחוב, מספר, נקודת ציון"/></label><button type="button" className="location-fill wide" onClick={useCurrentLocationForForm}><LocateFixed size={15}/> מילוי קואורדינטות לפי המיקום שלי</button><label>קו רוחב (Latitude)<input required type="number" step="any" value={form.lat} onChange={e=>setForm({...form,lat:e.target.value})} placeholder="31.778"/></label><label>קו אורך (Longitude)<input required type="number" step="any" value={form.lng} onChange={e=>setForm({...form,lng:e.target.value})} placeholder="35.235"/></label><label>סוג המקום<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})}><option>מרחב ציבורי</option><option>בית כנסת</option><option>מרכז מסחרי</option><option>תחבורה</option><option>בית חולים</option><option>עסק</option><option>אחר</option></select></label><label>שעות פעילות<input value={form.hours} onChange={e=>setForm({...form,hours:e.target.value})} placeholder="למשל: א׳–ה׳ 08:00–18:00"/></label><label className="check-label wide"><input type="checkbox" checked={form.hasTefillin} onChange={e=>setForm({...form,hasTefillin:e.target.checked})}/> יש תפילין זמינות במקום</label><label className="wide">הערות<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="הוראות הגעה, קומה, איש קשר וכדומה"/></label></div>
      <button className="submit-btn" type="submit"><Send size={17}/> שליחת עמדה לבדיקה</button>
    </form></div>}

    {showReport&&selected&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setShowReport(false)}}><form className="modal report-modal" onSubmit={sendReport}>
      <button type="button" className="modal-close" onClick={()=>setShowReport(false)}><X/></button><div className="modal-icon"><AlertCircle/></div><h2>דיווח על עמדה</h2><p>הדיווח על ״{selected.name}״ יועבר לבדיקה.</p>
      <label className="report-field">מה הבעיה? <select value={reportForm.type} onChange={e=>setReportForm({...reportForm,type:e.target.value})}><option value="no_tefillin">אין תפילין במקום</option><option value="closed">המקום סגור או שהעמדה הוסרה</option><option value="wrong_address">הכתובת או המיקום שגויים</option><option value="wrong_hours">שעות הפעילות שגויות</option><option value="duplicate">עמדה כפולה</option><option value="other">בעיה אחרת</option></select></label>
      <label className="report-field">פרטים נוספים (לא חובה)<textarea value={reportForm.details} onChange={e=>setReportForm({...reportForm,details:e.target.value})} placeholder="אפשר להוסיף פרטים שיעזרו לנו לבדוק..."/></label>
      <button className="submit-btn" type="submit"><Send size={17}/> שליחת דיווח</button>
    </form></div>}

    {showAdmin&&isStaff&&<div className="overlay admin-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAdmin(false)}}><section className="modal admin-modal" aria-label="מערכת ניהול">
      <button type="button" className="modal-close" onClick={()=>setShowAdmin(false)}><X/></button>
      <div className="modal-icon"><Shield/></div><h2>מערכת ניהול</h2><p>אישור עמדות שהוצעו על ידי הקהילה וטיפול בדיווחים.</p>
      <div className="admin-tabs"><button className={adminTab==='stations'?'active':''} onClick={()=>setAdminTab('stations')}><ClipboardCheck size={16}/> עמדות לאישור ({pendingStations.length})</button><button className={adminTab==='reports'?'active':''} onClick={()=>setAdminTab('reports')}><AlertCircle size={16}/> דיווחים פתוחים ({adminReports.filter(r=>r.status==='open').length})</button></div>
      {adminLoading?<div className="admin-empty">טוען נתוני ניהול...</div>:adminTab==='stations'?<div className="admin-items">
        {!pendingStations.length&&<div className="admin-empty">אין כרגע עמדות שממתינות לאישור.</div>}
        {pendingStations.map(station=><article className="admin-item" key={station.id}><div><strong>{station.name}</strong><span>{station.city} · {station.address}</span><small>{station.hasTefillin?'דווח שיש תפילין במקום':'לא דווח שיש תפילין'} · {station.hours}</small><small>מיקום: {station.lat.toFixed(5)}, {station.lng.toFixed(5)}</small>{station.notes&&<p>{station.notes}</p>}</div><div className="admin-actions"><button className="approve-btn" onClick={()=>void moderateStation(station,'approved')}>אישור</button><button className="reject-btn" onClick={()=>void moderateStation(station,'rejected')}>דחייה</button></div></article>)}
      </div>:<div className="admin-items">
        {!adminReports.length&&<div className="admin-empty">אין כרגע דיווחים פתוחים.</div>}
        {adminReports.map(report=>{const station=stations.find(item=>item.id===report.station_id)||pendingStations.find(item=>item.id===report.station_id);return <article className="admin-item" key={report.id}><div><strong>{station?.name||'דיווח על עמדה'}</strong><span>{station?`${station.city} · ${station.address}`:`מזהה עמדה: ${report.station_id}`}</span><small>{({no_tefillin:'אין תפילין במקום',closed:'המקום סגור או שהעמדה הוסרה',wrong_address:'כתובת או מיקום שגויים',wrong_hours:'שעות פעילות שגויות',duplicate:'עמדה כפולה',other:'בעיה אחרת'} as Record<string,string>)[report.report_type]||report.report_type} · {new Date(report.created_at).toLocaleDateString('he-IL')}</small>{report.details&&<p>{report.details}</p>}</div><div className="admin-actions">{report.status==='open'&&<button className="review-btn" onClick={()=>void updateReport(report,'reviewing')}>בטיפול</button>}<button className="approve-btn" onClick={()=>void updateReport(report,'resolved')}>טופל</button><button className="reject-btn" onClick={()=>void updateReport(report,'dismissed')}>סגירה</button></div></article>})}
      </div>}
      <button className="admin-refresh" onClick={()=>void loadAdminData()}>רענון נתונים</button>
    </section></div>}

    {showReminder&&<ReminderPanel onClose={()=>setShowReminder(false)} onNotice={setNotice}/> }
    {showGuide&&<TefillinGuide onClose={()=>setShowGuide(false)} onNotice={setNotice}/> }

    {showAuth&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAuth(false)}}><form className="modal auth-modal" onSubmit={sendMagicLink}>
      <button type="button" className="modal-close" onClick={()=>setShowAuth(false)}><X/></button><div className="modal-icon"><LogIn/></div><h2>התחברות לקהילה</h2><p>התחברו באמצעות קישור חד-פעמי למייל כדי להוסיף עמדות ולדווח.</p><label>כתובת דוא״ל<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label><button className="submit-btn" type="submit">שליחת קישור התחברות</button>{authMessage&&<div className="auth-message">{authMessage}</div>}</form></div>}
  </div>;
}