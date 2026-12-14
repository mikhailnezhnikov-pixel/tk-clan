(() => {
  'use strict';
  const date = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'
  });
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
    return {message:parts.join(' · '),warning:old + unknown > 0};
  };
})();
