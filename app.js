async function leerRespuesta(respuesta) {
  const datos = await respuesta.json().catch(() => ({
    mensaje: "El servidor no devolvió una respuesta JSON válida."
  }));
  if (!respuesta.ok) throw new Error(datos.mensaje || "Error HTTP " + respuesta.status);
  return datos;
}

document.addEventListener("alpine:init", () => {
  Alpine.data("listaUsuarios", () => ({
    usuarios: [],
    cargando: true,
    error: "",

    async cargar() {
      this.cargando = true;
      this.error = "";

      const token = sessionStorage.getItem("jwt");
      if (!token) {
        this.error = "Debes iniciar sesión para ver los usuarios registrados.";
        this.cargando = false;
        return;
      }

      try {
        const respuesta = await fetch("/api/usuarios", {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        this.usuarios = await leerRespuesta(respuesta);
      } catch (error) {
        this.error = error.message;
        if (error.message.includes("vencido") || error.message.includes("inválido")) {
          sessionStorage.removeItem("jwt");
        }
      } finally {
        this.cargando = false;
      }
    }
  }));

  Alpine.data("cuenta", (modo) => ({
    modo,
    usuario: "",
    clave: "",
    mensaje: "",
    error: false,
    enviando: false,

    async enviar() {
      this.mensaje = "";
      this.error = false;
      this.enviando = true;
      const ruta = this.modo === "registro" ? "/api/registro" : "/api/login";

      try {
        const respuesta = await fetch(ruta, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ usuario: this.usuario.trim(), clave: this.clave })
        });

        const datos = await leerRespuesta(respuesta);
        this.mensaje = datos.mensaje;

        if (this.modo === "login" && datos.token) {
          sessionStorage.setItem("jwt", datos.token);
        }

        this.usuario = "";
        this.clave = "";

        const destino = this.modo === "registro" ? "/login.html" : "/";
        window.setTimeout(() => window.location.assign(destino), 1000);
      } catch (error) {
        this.error = true;
        this.mensaje = error.message;
      } finally {
        this.enviando = false;
      }
    }
  }));

  Alpine.data("mesaRuleta", () => ({
    autenticado: false,
    usuario: "",
    saldo: 0,
    montoDeposito: "",
    apuestas: [],
    cargando: true,
    girando: false,
    mensaje: "",
    error: false,

    fichaSeleccionada: 10,
    fichasDisponibles: [10, 25, 50, 100, 500],
    apuestasMesa: {},
    historialClicks: [],
    ultimaJugadaMesa: null,
    anguloRuleta: 0,
    ultimoNumeroGanador: null,

    ordenRuleta: [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
      5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ],
    numerosRojos: [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36],

    filasTablero: [
      [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
      [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
      [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]
    ],

    esRojo(n) {
      return this.numerosRojos.includes(n);
    },

    get totalEnMesa() {
      return Object.values(this.apuestasMesa).reduce((acc, item) => acc + item.monto, 0);
    },

    get saldoDisponible() {
      return this.saldo - this.totalEnMesa;
    },

    montoEnCasilla(tipo, seleccion) {
      const clave = `${tipo}:${seleccion}`;
      return this.apuestasMesa[clave]?.monto || 0;
    },

    ponerFicha(tipo, seleccion) {
      if (this.girando) return;
      if (this.saldoDisponible < this.fichaSeleccionada) {
        this.error = true;
        this.mensaje = "No te queda saldo suficiente para agregar otra ficha de " + this.fichaSeleccionada + ".";
        return;
      }

      const clave = `${tipo}:${seleccion}`;
      if (!this.apuestasMesa[clave]) {
        this.apuestasMesa[clave] = { tipo, seleccion: String(seleccion), monto: 0 };
      }
      this.apuestasMesa[clave].monto += this.fichaSeleccionada;
      this.historialClicks.push({ clave, monto: this.fichaSeleccionada });
      this.mensaje = "";
    },

    quitarFicha(tipo, seleccion) {
      if (this.girando) return;
      const clave = `${tipo}:${seleccion}`;
      if (!this.apuestasMesa[clave]) return;

      const resta = Math.min(this.apuestasMesa[clave].monto, this.fichaSeleccionada);
      this.apuestasMesa[clave].monto -= resta;
      if (this.apuestasMesa[clave].monto <= 0) {
        delete this.apuestasMesa[clave];
      }
    },

    deshacerFicha() {
      if (this.girando || this.historialClicks.length === 0) return;
      const ultimo = this.historialClicks.pop();
      if (this.apuestasMesa[ultimo.clave]) {
        this.apuestasMesa[ultimo.clave].monto -= ultimo.monto;
        if (this.apuestasMesa[ultimo.clave].monto <= 0) {
          delete this.apuestasMesa[ultimo.clave];
        }
      }
    },

    limpiarMesa() {
      if (this.girando) return;
      this.apuestasMesa = {};
      this.historialClicks = [];
      this.mensaje = "";
    },

    repetirApuesta() {
      if (this.girando || !this.ultimaJugadaMesa) return;
      const copia = JSON.parse(JSON.stringify(this.ultimaJugadaMesa));
      const costo = Object.values(copia).reduce((acc, item) => acc + item.monto, 0);
      if (costo > this.saldo) {
        this.error = true;
        this.mensaje = "Saldo insuficiente para repetir la última apuesta.";
        return;
      }
      this.apuestasMesa = copia;
      this.historialClicks = [];
      this.mensaje = "";
    },

    dibujarRuleta() {
      const canvas = document.getElementById("canvasRuleta");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const radio = cx - 6;
      const total = 37;
      const arco = (2 * Math.PI) / total;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < total; i++) {
        const num = this.ordenRuleta[i];
        const anguloCentro = -Math.PI / 2 + i * arco;
        const anguloInicio = anguloCentro - arco / 2;
        const anguloFin = anguloCentro + arco / 2;

        // Casilla de color
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radio, anguloInicio, anguloFin);
        ctx.closePath();

        ctx.fillStyle = num === 0 ? "#15803d" : (this.esRojo(num) ? "#dc2626" : "#111827");
        ctx.fill();
        ctx.strokeStyle = "#e2b714";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Número centrado exactamente en su propia casilla
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(i * arco);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(num), 0, -radio + 16);
        ctx.restore();
      }

      // Aro divisor de números y centro dorado
      ctx.beginPath();
      ctx.arc(cx, cy, radio - 30, 0, 2 * Math.PI);
      ctx.strokeStyle = "rgba(226, 183, 20, 0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, 2 * Math.PI);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#e2b714";
      ctx.stroke();
    },

    async cargarTodo() {
      this.cargando = true;
      this.error = false;
      const token = sessionStorage.getItem("jwt");

      if (!token) {
        this.autenticado = false;
        this.cargando = false;
        this.error = true;
        this.mensaje = "Debes iniciar sesión para acceder a la mesa.";
        return;
      }

      try {
        const headers = { "Authorization": `Bearer ${token}` };
        const [resPerfil, resApuestas] = await Promise.all([
          fetch("/api/perfil", { headers }),
          fetch("/api/apuestas", { headers })
        ]);

        const perfil = await leerRespuesta(resPerfil);
        const historial = await leerRespuesta(resApuestas);

        this.autenticado = true;
        this.usuario = perfil.usuario;
        this.saldo = perfil.saldo;
        this.apuestas = historial;
        this.$nextTick(() => this.dibujarRuleta());
      } catch (err) {
        this.autenticado = false;
        this.error = true;
        this.mensaje = err.message;
        if (err.message.includes("vencido") || err.message.includes("inválido")) {
          sessionStorage.removeItem("jwt");
        }
      } finally {
        this.cargando = false;
      }
    },

    async depositar() {
      const token = sessionStorage.getItem("jwt");
      if (!token || this.girando) return;

      this.mensaje = "";
      this.error = false;

      try {
        const respuesta = await fetch("/api/depositar", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ monto: Number(this.montoDeposito) })
        });

        const datos = await leerRespuesta(respuesta);
        this.saldo = datos.saldo;
        this.montoDeposito = "";
        this.mensaje = datos.mensaje;
      } catch (err) {
        this.error = true;
        this.mensaje = err.message;
      }
    },

    reproducirSonidoGiro(duracion = 4.2) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        if (this.audioCtx.state === "suspended") {
          this.audioCtx.resume();
        }

        const ahora = this.audioCtx.currentTime;
        let t = 0;

        for (let paso = 0; paso < 60 && t < duracion - 0.15; paso++) {
          const progreso = t / duracion;
          const tiempoGolpe = ahora + t;

          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();

          osc.type = "triangle";
          const freqInicial = 950 - progreso * 350;
          osc.frequency.setValueAtTime(freqInicial, tiempoGolpe);
          osc.frequency.exponentialRampToValueAtTime(220, tiempoGolpe + 0.025);

          const volumen = 0.18 * (1 - progreso * 0.35);
          gain.gain.setValueAtTime(volumen, tiempoGolpe);
          gain.gain.exponentialRampToValueAtTime(0.001, tiempoGolpe + 0.028);

          osc.connect(gain);
          gain.connect(this.audioCtx.destination);

          osc.start(tiempoGolpe);
          osc.stop(tiempoGolpe + 0.03);

          t += 0.045 + Math.pow(progreso, 2.2) * 0.34;
        }
      } catch (e) {
        console.warn("Audio no disponible:", e);
      }
    },

    reproducirSonidoResultado(gano) {
      try {
        if (!this.audioCtx) return;
        const ahora = this.audioCtx.currentTime;
        const notas = gano ? [523.25, 659.25, 783.99] : [220, 185];

        notas.forEach((freq, idx) => {
          const inicio = ahora + idx * 0.11;
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();

          osc.type = gano ? "sine" : "triangle";
          osc.frequency.setValueAtTime(freq, inicio);

          gain.gain.setValueAtTime(0.14, inicio);
          gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.25);

          osc.connect(gain);
          gain.connect(this.audioCtx.destination);

          osc.start(inicio);
          osc.stop(inicio + 0.26);
        });
      } catch (e) {
        console.warn("Audio resultado no disponible:", e);
      }
    },

    async girarRuleta() {
      const token = sessionStorage.getItem("jwt");
      const lista = Object.values(this.apuestasMesa);
      if (!token || this.girando || lista.length === 0) return;

      this.girando = true;
      this.mensaje = "Girando la ruleta...";
      this.error = false;
      this.ultimoNumeroGanador = null;

      try {
        const respuesta = await fetch("/api/apuestas", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({ apuestas: lista })
        });

        const datos = await leerRespuesta(respuesta);

        const idx = this.ordenRuleta.indexOf(datos.apuesta.numeroSalido);
        const paso = 360 / 37;
        const objetivoMod = (360 - idx * paso) % 360;
        const actualMod = ((this.anguloRuleta % 360) + 360) % 360;
        let delta = objetivoMod - actualMod;
        if (delta < 0) delta += 360;
        this.anguloRuleta += 360 * 5 + delta;

        window.setTimeout(() => {
          this.saldo = datos.saldo;
          this.ultimoNumeroGanador = datos.apuesta.numeroSalido;
          this.ultimaJugadaMesa = JSON.parse(JSON.stringify(this.apuestasMesa));
          this.apuestasMesa = {};
          this.historialClicks = [];
          this.apuestas.unshift(datos.apuesta);
          if (this.apuestas.length > 10) this.apuestas.pop();

          this.error = datos.apuesta.variacion < 0;
          this.mensaje = datos.mensaje;
          this.girando = false;
          this.reproducirSonidoResultado(datos.apuesta.variacion > 0);
        }, 4250);

        this.reproducirSonidoGiro(4.2);
      } catch (err) {
        this.error = true;
        this.mensaje = err.message;
        this.girando = false;
      }
    }
  }));
});