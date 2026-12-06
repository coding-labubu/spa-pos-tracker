export function bookingVoiceLanguage(locale) {
  if (locale === 'zh-TW') return 'zh-TW';
  return locale === 'zh' || locale === 'zh-CN' ? 'zh-CN' : 'en-US';
}

export function createBookingVoice({
  runtime=window, language, onTranscript, onStatus, onBusy, onPlaying, limit=600,
  listenMs=45000, stopMs=4000
}) {
  const Recognition = runtime.SpeechRecognition || runtime.webkitSpeechRecognition;
  const canListen = typeof Recognition==='function' && runtime.isSecureContext!==false;
  const canSpeak = !!runtime.speechSynthesis && typeof runtime.SpeechSynthesisUtterance==='function';
  let current=null, listeningTimer=null, endTimer=null, disposed=false, playback=[];

  function finish(record,status) {
    if (current!==record) return false;
    current=null;
    runtime.clearTimeout(listeningTimer);
    runtime.clearTimeout(endTimer);
    record.engine.onstart=record.engine.onresult=record.engine.onerror=record.engine.onend=null;
    onBusy(false);
    if (status) onStatus(status);
    return true;
  }

  function cancel(status='cancelled') {
    const record=current;
    if (!record || !finish(record,status)) return;
    try { record.engine.abort(); } catch {}
  }

  function stop() {
    const record=current;
    if (!record || record.stopping) return;
    // The permission prompt may still be open. Cancel an unstarted capture.
    if (!record.started) {cancel();return;}
    record.stopping=true;
    onStatus('finishing');
    endTimer=runtime.setTimeout(()=>cancel(record.hasText?'transcribed':'no-speech'),stopMs);
    try { record.engine.stop(); }
    catch { cancel(record.hasText?'transcribed':'unavailable'); }
  }

  function stopSpeech() {
    if (!playback.length) return;
    playback=[];
    try { runtime.speechSynthesis.cancel(); } catch {}
    onPlaying(false);
  }

  function start() {
    if (disposed || !canListen || current) return;
    stopSpeech();
    let engine;
    try { engine=new Recognition(); }
    catch { onStatus('unavailable');return; }
    const record={engine,started:false,stopping:false,hasText:false,seen:new Set()};
    current=record;
    engine.lang=language();
    engine.continuous=false;
    engine.interimResults=true;
    engine.maxAlternatives=1;
    engine.onstart=()=>{
      if (current!==record) return;
      record.started=true;
      onStatus('listening');
    };
    engine.onresult=event=>{
      if (current!==record) return;
      const final=[];
      for (let i=event.resultIndex || 0;i<event.results.length;i++) {
        const result=event.results[i];
        if (!result.isFinal || record.seen.has(i)) continue;
        record.seen.add(i);
        const transcript=result[0]?.transcript?.trim();
        if (transcript) final.push(transcript);
      }
      if (final.length) {
        record.hasText=true;
        onTranscript(final.join(' ').slice(0,limit));
      }
    };
    engine.onerror=event=>{
      const code=event.error || 'unavailable';
      finish(record,code==='aborted'?'cancelled':code);
    };
    engine.onend=()=>finish(record,record.hasText?'transcribed':'no-speech');
    onBusy(true);
    onStatus('starting');
    listeningTimer=runtime.setTimeout(()=>record.started?stop():cancel('unavailable'),listenMs);
    try { engine.start(); }
    catch { cancel('unavailable'); }
  }

  function speak(parts) {
    if (disposed || !canSpeak || current) return;
    stopSpeech();
    const utterances=parts.filter(Boolean).map(text=>{
      const utterance=new runtime.SpeechSynthesisUtterance(text);
      utterance.lang=language();
      return utterance;
    });
    if (!utterances.length) return;
    playback=utterances;
    const last=utterances.at(-1);
    last.onend=()=>{if (playback===utterances) {playback=[];onPlaying(false);}};
    for (const utterance of utterances) utterance.onerror=()=>{
      if (playback!==utterances) return;
      stopSpeech();
      onStatus('playback-error');
    };
    onPlaying(true);
    try { for (const utterance of utterances) runtime.speechSynthesis.speak(utterance); }
    catch { stopSpeech();onStatus('playback-error'); }
  }

  function dispose() {
    disposed=true;
    cancel(null);
    stopSpeech();
  }
  return {canListen,canSpeak,start,stop,cancel,speak,stopSpeech,dispose,isListening:()=>!!current};
}
