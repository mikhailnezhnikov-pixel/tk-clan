(() => {
  'use strict';
  const date = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'
  });
  // Yakutsk UTC+9. Align to the next boundary even when the page opens mid-hour.
  window.tkDistrictRefreshDelay = (now=Date.now()) => {
    const local=new Date(now+9*3600000);
    const tuesday=local.getUTCDay()===2 && local.getUTCHours()===20;
    const step=tuesday && local.getUTCMinutes()>=45 ? 60000 : 3600000;
    const next=now-now%step+step;
    const start=now-now%3600000+45*60000;
    return (tuesday && now<start ? start : next)-now;
  };
  // Compare the actual leaders, independently of TK's position or score to overtake.
  window.tkDistrictGap = rows => {
    if (!Array.isArray(rows)) return null;
    const first=rows.find(r=>r?.rank===1)?.points;
    const second=rows.find(r=>r?.rank===2)?.points;
    if (!Number.isSafeInteger(first)||!Number.isSafeInteger(second)||second<0||first<second) return null;
    return first-second;
  };
  window.tkCloseDistrictGap = rows => {
    const gap=window.tkDistrictGap(rows);
    return gap!==null && gap<3000000 ? gap : null;
  };
  window.tkCompareDistrictGaps = (a,b) => {
    const diff=(window.tkDistrictGap(a.ranking ?? a.top) ?? Infinity) -
               (window.tkDistrictGap(b.ranking ?? b.top) ?? Infinity);
    return diff || a.city.localeCompare(b.city,'ru') || a.name.localeCompare(b.name,'ru');
  };
  // Same two-hour window as district_cabinet.FRESH_SECONDS.
  const maxAge = 2 * 3600;
  window.tkDistrictFreshness = (rows, now = Math.floor(Date.now()/1000)) => {
    if (!rows.length) return {message:'Пока нет подтверждённых снимков.', warning:false};
    let latest = 0, old = 0, unknown = 0;
    for (const {captured_at:stamp} of rows) {
      if (!Number.isSafeInteger(stamp) || stamp <= 0 || stamp > now + 300) {
        unknown++;
        continue;
      }
      latest = Math.max(latest,stamp);
      if (now - stamp > maxAge) old++;
    }
    const parts = ['Округов — '+rows.length];
    if (latest) parts.push('Последний замер '+date.format(latest*1000)+' (Якутск)');
    if (old) parts.push('Снимков старше 2 ч — '+old);
    if (unknown) parts.push('Без точного времени — '+unknown);
    parts.push('Проверка каждый час, во вторник с 20:45 до 21:00 по Якутску — каждую минуту');
    return {message:parts.join(' · '),warning:old + unknown > 0};
  };
})();
