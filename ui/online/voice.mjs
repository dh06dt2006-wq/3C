/**
 * Nói chuyện trong phòng. Âm thanh đi thẳng giữa hai trình duyệt bằng WebRTC;
 * máy chủ phòng chỉ chuyển lời chào để hai bên tìm thấy nhau.
 */
const MIC = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};
export const VOICE_TEXT = {
  off: "Bật mic",
  asking: "Đang xin phép dùng mic…",
  on: "Tắt mic",
  muted: "Bật mic",
};
export const VOICE_ERRORS = {
  NotAllowedError:
    "Trình duyệt đang chặn mic. Cho phép mic ở biểu tượng cạnh địa chỉ trang rồi thử lại.",
  NotFoundError: "Máy này không có mic.",
  NotReadableError: "Mic đang được app khác dùng.",
  unsupported:
    "Trình duyệt chỉ cho dùng mic khi trang mở bằng https. Hai người có thể gọi bằng app khác.",
};

export class Voice {
  /** @param {import("./room-client.mjs").RoomClient} client */
  constructor(client) {
    this.client = client;
    /** off · asking · on · muted */
    this.state = "off";
    /** Người kia: off · on, và đường tiếng: none · linking · live · failed */
    this.peer = "off";
    this.link = "none";
    this.blocked = false;
    this.error = null;
    this.listeners = new Set();
    this.off = [
      client.on("relay", (d) => d?.k === "rtc" && this.receive(d)),
      client.on("people", () => this.onPeople()),
    ];
  }
  onChange(run) {
    this.listeners.add(run);
    return () => this.listeners.delete(run);
  }
  changed(patch) {
    Object.assign(this, patch);
    for (const run of [...this.listeners]) run(this);
  }
  tell(message) {
    this.client.relay({ k: "rtc", ...message });
  }
  get here() {
    return Boolean(this.client.peer?.online);
  }

  /** Nút mic: lần đầu xin phép và nối, các lần sau chỉ tắt hoặc mở tiếng. */
  async toggle() {
    if (this.state === "asking") return;
    if (this.stream) {
      const on = this.state !== "on";
      for (const track of this.stream.getAudioTracks()) track.enabled = on;
      this.changed({ state: on ? "on" : "muted" });
      this.tell({ mic: on });
      return;
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !globalThis.RTCPeerConnection
    ) {
      this.changed({ error: "unsupported" });
      return;
    }
    this.changed({ state: "asking", error: null });
    try {
      const stream = await navigator.mediaDevices.getUserMedia(MIC);
      // Rời phòng trong lúc trình duyệt còn đang hỏi.
      if (this.state !== "asking") {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      this.stream = stream;
    } catch (error) {
      this.changed({ state: "off", error: error.name });
      return;
    }
    this.changed({ state: "on" });
    this.tell({ mic: true });
    if (this.here) await this.attach();
  }
  async attach() {
    const pc = await this.open();
    if (!this.stream || this.pc !== pc) return;
    const sending = pc.getSenders().some((sender) => sender.track);
    if (!sending)
      for (const track of this.stream.getTracks())
        pc.addTrack(track, this.stream);
  }
  async open() {
    if (this.pc) return this.pc;
    this.opening ||= this.client.ice().then((iceServers) => {
      const pc = new RTCPeerConnection({ iceServers });
      // Hai bên cùng chào một lúc thì người ngồi chỗ 1 nhường.
      this.polite = this.client.seat === 1;
      this.making = false;
      pc.onnegotiationneeded = async () => {
        try {
          this.making = true;
          await pc.setLocalDescription();
          this.tell({ sdp: pc.localDescription });
        } catch (error) {
          console.warn("Không chào được:", error);
        } finally {
          this.making = false;
        }
      };
      pc.onicecandidate = ({ candidate }) => this.tell({ ice: candidate });
      pc.ontrack = ({ streams: [stream] }) => this.play(stream);
      pc.onconnectionstatechange = () => {
        if (this.pc !== pc) return;
        const { connectionState: state } = pc;
        if (state === "failed") pc.restartIce();
        this.changed({
          link:
            state === "connected"
              ? "live"
              : state === "failed"
                ? "failed"
                : "linking",
        });
      };
      this.pc = pc;
      this.opening = null;
      this.changed({ link: "linking" });
      return pc;
    });
    return this.opening;
  }
  /** Bắt tay kiểu "nhường nhau": một bên bỏ lời chào của mình khi trùng lúc. */
  async receive({ sdp, ice, mic }) {
    if (typeof mic === "boolean") this.changed({ peer: mic ? "on" : "off" });
    if (!sdp && ice === undefined) return;
    if (!globalThis.RTCPeerConnection) return;
    const pc = await this.open();
    try {
      if (sdp) {
        const clash =
          sdp.type === "offer" &&
          (this.making || pc.signalingState !== "stable");
        this.ignoring = clash && !this.polite;
        if (this.ignoring) return;
        await pc.setRemoteDescription(sdp);
        if (sdp.type === "offer") {
          await pc.setLocalDescription();
          this.tell({ sdp: pc.localDescription });
        }
      } else
        try {
          await pc.addIceCandidate(ice);
        } catch (error) {
          if (!this.ignoring) throw error;
        }
    } catch (error) {
      console.warn("Không nối được tiếng:", error);
    }
  }
  play(stream) {
    this.audio ||= Object.assign(document.createElement("audio"), {
      autoplay: true,
    });
    this.audio.srcObject = stream;
    this.unblock();
  }
  /** Có trình duyệt chỉ phát tiếng sau khi người dùng bấm một nút. */
  unblock() {
    return this.audio?.play().then(
      () => this.changed({ blocked: false }),
      () => this.changed({ blocked: true }),
    );
  }
  onPeople() {
    if (this.here === this.was) return;
    this.was = this.here;
    if (!this.here) {
      // Người kia rớt mạng hoặc tải lại trang: đường cũ hỏng, chờ họ quay lại.
      this.hangUp();
      this.changed({ peer: "off", link: "none" });
    } else if (this.stream) {
      this.tell({ mic: this.state === "on" });
      this.attach();
    }
  }
  hangUp() {
    this.pc?.close();
    this.pc = null;
    this.opening = null;
    if (this.audio) this.audio.srcObject = null;
  }
  stop() {
    for (const off of this.off) off();
    for (const track of this.stream?.getTracks() || []) track.stop();
    this.stream = null;
    this.hangUp();
    this.changed({ state: "off", peer: "off", link: "none" });
  }
}
