// Sends a video to the site in parts of 1 MB. One that is too large is first made smaller here, which takes as long as it plays.
window.weVideo = (() => {
  const partBytes = 1_000_000
  const words = {
    th: { large: 'วิดีโอนี้ใหญ่เกินไป ลองใช้คลิปที่สั้นลง', full: 'พื้นที่เก็บไฟล์เต็มแล้ว', kind: 'เปิดวิดีโอนี้ในเบราว์เซอร์ไม่ได้ ลองแปลงเป็น MP4 (H.264) ก่อน', failed: 'ส่งวิดีโอไม่สำเร็จ', send: (n) => `กำลังส่งวิดีโอ ${n}%`, small: (n) => `กำลังย่อวิดีโอ ${n}% เปิดหน้านี้ค้างไว้` },
    de: { large: 'Dieses Video ist zu groß. Nehmen Sie ein kürzeres.', full: 'Der Speicher ist voll.', kind: 'Dieses Video lässt sich im Browser nicht abspielen. Wandeln Sie es in MP4 (H.264) um.', failed: 'Das Video konnte nicht gesendet werden.', send: (n) => `Video wird gesendet ${n}%`, small: (n) => `Video wird verkleinert ${n}%. Lassen Sie diese Seite offen.` },
    en: { large: 'This video is too large. Use a shorter one.', full: 'The file storage is full.', kind: 'Browsers cannot play this video. Convert it to MP4 (H.264) first.', failed: 'The video could not be sent', send: (n) => `Sending the video ${n}%`, small: (n) => `Making the video smaller ${n}%. Keep this page open.` },
  }
  const isVideo = (name) => /\.(mp4|m4v|mov|webm)$/i.test(name)
  const open = (blob, say) =>
    new Promise((yes, no) => {
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      const timer = setTimeout(() => no(new Error(say.kind)), 20000)
      video.onloadeddata = () => { clearTimeout(timer); if (video.videoWidth) yes(video); else no(new Error(say.kind)) }
      video.onerror = () => { clearTimeout(timer); no(new Error(say.kind)) }
      video.src = URL.createObjectURL(blob)
    })
  async function smaller(video, limit, say, tell) {
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((one) => window.MediaRecorder?.isTypeSupported(one))
    const rate = Math.floor((limit * 8 * 0.8) / video.duration) - 128_000
    // Below this it would only be a blur.
    if (!type || !Number.isFinite(video.duration) || rate < 500_000) throw new Error(say.large)
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round((video.videoWidth * scale) / 2) * 2
    canvas.height = Math.round((video.videoHeight * scale) / 2) * 2
    const pen = canvas.getContext('2d')
    const stream = canvas.captureStream(30)
    let sound
    try {
      // The sound goes into the recording and not to the loudspeakers.
      sound = new AudioContext()
      await sound.resume()
      const out = sound.createMediaStreamDestination()
      sound.createMediaElementSource(video).connect(out)
      video.muted = false
      for (const track of out.stream.getAudioTracks()) stream.addTrack(track)
    } catch { video.muted = true }
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 128_000, mimeType: type, videoBitsPerSecond: Math.min(rate, 4_000_000) })
    const bits = []
    recorder.ondataavailable = (event) => { if (event.data.size) bits.push(event.data) }
    const stopped = new Promise((yes) => { recorder.onstop = yes })
    const ended = new Promise((yes, no) => { video.onended = yes; video.onerror = () => no(new Error(say.failed)) })
    const draw = () => { pen.drawImage(video, 0, 0, canvas.width, canvas.height); tell(say.small(Math.round((video.currentTime / video.duration) * 100))) }
    const timer = setInterval(draw, 33)
    recorder.start(1000)
    try {
      await video.play()
      await ended
    } finally {
      clearInterval(timer)
      recorder.stop()
      sound?.close()
    }
    await stopped
    const made = new Blob(bits, { type: type.split(';')[0] })
    if (made.size > limit) throw new Error(say.large)
    return made
  }
  /** Sends one video; answers its address on the site. `to` is where the editor takes videos. */
  async function send(blob, name, to, limit, lang, tell = () => {}) {
    const say = words[lang] ?? words.en
    const video = await open(blob, say)
    try {
      const body = blob.size > limit ? await smaller(video, limit, say, tell) : blob
      const parts = Math.ceil(body.size / partBytes)
      let id = ''
      for (let part = 0; part < parts; part++) {
        tell(say.send(Math.round((part / parts) * 100)))
        const last = part === parts - 1
        const response = await fetch(`${to}?part=${part}&id=${id}&name=${encodeURIComponent(name.slice(-100))}${last ? '&last=1' : ''}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: body.slice(part * partBytes, (part + 1) * partBytes) })
        const answer = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(say[answer.error] ?? say.failed)
        if (last) return answer.url
        id = answer.id
      }
      throw new Error(say.failed)
    } finally {
      URL.revokeObjectURL(video.src)
    }
  }
  return { isVideo, send }
})()
