"""Convert the verified Russian visible TOP-5 layout to an observation.

Only the provided diagnostic text is read. No game/network requests, no
assumed canonical IDs, no raw diagnostic retention on the server.
"""
from __future__ import annotations
import datetime as dt
import json
import re
import sys
import time
from pathlib import Path
from district_rankings import validate, ingest, InvalidObservation

_MONTHS = {"января":1,"февраля":2,"марта":3,"апреля":4,"мая":5,"июня":6,
           "июля":7,"августа":8,"сентября":9,"октября":10,"ноября":11,"декабря":12}

def _end_time(lines, captured):
    # Example: 1 декабря в 21:00 GMT+9 - 8 декабря в 21:00 GMT+9.
    pattern=r"(\d{1,2})\s+([а-яё]+)\s+в\s+(\d{1,2}):(\d{2})\s+GMT([+-]\d{1,2})(?::(\d{2}))?"
    for line in lines:
        hits=list(re.finditer(pattern,line,re.I))
        if len(hits)!=2:continue
        try:
            def date_at(m,year):
                day,month,hour,minute,offset,offmin=m.groups()
                hours=int(offset);sign=-1 if offset.startswith("-") else 1
                zone=dt.timezone(dt.timedelta(hours=hours,minutes=sign*int(offmin or 0)))
                return dt.datetime(year,_MONTHS[month.lower()],int(day),int(hour),int(minute),tzinfo=zone)
            start=date_at(hits[0],captured.year)
            if start>captured+dt.timedelta(days=180):start=date_at(hits[0],captured.year-1)
            end=date_at(hits[1],start.year)
            if end<=start:end=date_at(hits[1],start.year+1)
            if end-start<=dt.timedelta(days=45):return int(end.timestamp())
        except (ValueError,KeyError,OverflowError):pass
    return None

def parse_capture(document):
    if not isinstance(document,dict) or document.get("schema")!="topking-hk-district-capture-v1":
        raise InvalidObservation("expected dedicated district capture")
    try:
        captured=dt.datetime.fromisoformat(document["exportedAt"].replace("Z","+00:00"))
        if captured.tzinfo is None:raise ValueError()
    except (AttributeError,ValueError,KeyError):raise InvalidObservation("invalid capture timestamp")
    capture=document.get("districtCapture")
    if not isinstance(capture,dict) or not isinstance(capture.get("panels"),list):
        raise InvalidObservation("missing capture panels")
    results=[]
    for panel in capture["panels"]:
        text=panel.get("text") if isinstance(panel,dict) else None
        if not isinstance(text,str):continue
        lines=[l.strip() for l in text.splitlines() if l.strip()]
        try:
            idx=lines.index("Участники")
            info=lines.index("Инфо",idx+1)
        except ValueError:continue
        if info!=idx+1:continue
        titles=[l for l in lines[:idx] if " — " in l and "Захват Округов" not in l]
        if len(titles)!=1:continue
        city,name=titles[0].split(" — ",1)
        rows=[];cursor=info+1
        for rank in range(1,6):
            if cursor>=len(lines):break
            explicit=lines[cursor]
            if explicit==str(rank):cursor+=1
            elif rank>=4:break  # only medal ranks 1..3 are unnumbered in the verified layout
            if cursor+1>=len(lines):break
            clan,points=lines[cursor:cursor+2]
            if not re.fullmatch(r"\d(?:[\d\s\u202f\u00a0]*\d)?",points):break
            try:score=int(re.sub(r"\s","",points))
            except ValueError:break
            if not clan or re.fullmatch(r"\d+",clan):break
            rows.append({"rank":rank,"clan_id":None,"identity_kind":"display_name",
                         "name":clan,"points":score,"progress":None})
            cursor+=2
        if len(rows)!=5:continue
        value={"schema_version":1,"captured_at":int(captured.timestamp()),"identity_kind":"display_name",
               "city":city,"name":name,"owner_status":"unknown","owner":None,
               "difficulty":None,"stages_total":None,"stages_completed":None,
               "operation_id":None,"ends_at":_end_time(lines[:idx],captured),
               "ranking_complete":True,"ranking":rows}
        results.append(validate(value))
    if len(results)!=1:raise InvalidObservation("one unambiguous complete TOP-5 panel required")
    return results[0]

def store_live_capture(path, document, *, now=None):
    """Authenticated caller only; store the five normalized public rows, not raw text."""
    if not isinstance(document, dict) or set(document) != {"schema", "exportedAt", "districtCapture"}:
        raise InvalidObservation("unexpected capture fields")
    capture=document.get("districtCapture")
    if not isinstance(capture,dict) or set(capture)!={"panels"} or not isinstance(capture["panels"],list) or len(capture["panels"])!=1:
        raise InvalidObservation("one public ranking panel required")
    panel=capture["panels"][0]
    if not isinstance(panel,dict) or set(panel)!={"text"} or not isinstance(panel["text"],str) or len(panel["text"])>1800:
        raise InvalidObservation("invalid ranking panel")
    current=int(time.time()) if now is None else now
    v=parse_capture(document)
    if abs(v["captured_at"]-current)>120:
        raise InvalidObservation("capture outside live window")
    if v["ends_at"] is None or v["ends_at"]<=current or "Захват Округов в разгаре" not in panel["text"]:
        raise InvalidObservation("active period not confirmed")
    # Server reception time is the authoritative freshness for live collection.
    v["captured_at"]=current
    return {"ok":True,"result":ingest(Path(path),v,now=current)}

if __name__=="__main__":
    print(json.dumps(parse_capture(json.loads(Path(sys.argv[1]).read_text())),ensure_ascii=False))
