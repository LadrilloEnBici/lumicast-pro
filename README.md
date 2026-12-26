# LumiCast Pro — Estudio de Proyección y Light Painting Automotriz

Aplicación Web Progresiva (PWA) y proyecto nativo Android (Capacitor) de precisión fotográfica diseñada para controlar un proyector **XGIMI Horizon Pro (4K, throw ratio 1.2:1)** desde un celular (optimizada para **Android / Xiaomi 14T HyperOS AMOLED 144Hz**), calibrada para fotografía nocturna de vehículos con **Sony A7 III**.

## 1. Cargar al instante en Android / Xiaomi 14T (PWA por Wi-Fi HTTPS)

Android Chrome exige **HTTPS** para habilitar Cámara trasera (`getUserMedia`), Giroscopio IMU, Control por Voz, `Wake Lock` e instalación PWA. LumiCast Pro levanta **HTTPS local automáticamente**:

```bash
npm install
npm run dev
```

1. Asegurate de que tu PC y el **Xiaomi 14T** estén en la misma red Wi-Fi.
2. En la terminal verás la URL LAN `https://<TU-IP>:5173` (o abrí la app en la PC y tocá el botón **Android / QR** en la barra superior para escanear el QR con la cámara del Xiaomi 14T).
3. La primera vez Chrome mostrará aviso de certificado local autofirmado: tocá **Configuración avanzada → Continuar al sitio (no seguro)**.
4. Tocá **Instalar** en la barra superior (o menú `⋮` de Chrome → *Añadir a pantalla de inicio / Instalar*) para usarla en pantalla completa AMOLED sin barras.

### Rutas disponibles
- `/` — **Modo Espejo (Single-Screen):** Botón **Proyección Limpia** (oculta toda la UI dejando `#000000` puro y bloquea orientación horizontal en Android; doble toque con dos dedos o `ESC` devuelve la UI).
- `/remote` — **Control Remoto Darkroom** desde el Xiaomi 14T.
- `/projector` — **Lienzo 4K 100% limpio** sincronizado en tiempo real por `BroadcastChannel` y WebSocket seguro (`wss://<TU-IP>:5173/lumicast-ws`).

## 2. Compilar APK Nativo para Xiaomi 14T (Capacitor Android)

El proyecto ya incluye la carpeta nativa `android/` preconfigurada con todos los permisos requeridos (`CAMERA`, `RECORD_AUDIO`, `WAKE_LOCK`, `HIGH_SAMPLING_RATE_SENSORS`), WebView acelerado por hardware y barras AMOLED en negro puro (`#000000`).

### Opción A — Local (con Android Studio + JDK 21)
```bash
npm run android:sync
npm run android:open
```
En Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)** (o conectar el Xiaomi 14T por USB con Depuración USB y presionar **Run**).

### Opción B — En la nube sin instalar Android Studio (GitHub Actions)
Subí el repositorio a GitHub y ejecutá el workflow `.github/workflows/build-android-apk.yml` (**Actions → Build LumiCast Pro Android APK → Run workflow**) para descargar `LumiCast-Pro-Android-APK` (`app-debug.apk`) e instalarlo directo en el Xiaomi 14T.

## Módulos Incluidos
1. **Checklist Interactivo de Pre-Rodaje:** Proyector XGIMI, Sony A7 III (con lanzamiento rápido de **Grilla de Enfoque 4K**) y Set (con prueba de **Blackout**).
2. **Calculadora Física del Set:** Ancho real proyectado (`Distancia / 1.2`), receta Sony A7 III (obturación, diafragma, ISO dual nativo `100` / `640`), compensación por ley del cuadrado inverso y alertas geométricas de altura.
3. **Motor de Proyección 4K @ 60fps:** Multi-Barra (1–3 barras), 6 patrones automotrices (Vaporwave, HDRI Strips, LiDAR, Túnel de Viento, Virtual City, Gobos con blur), Estrobo universal (1–30 Hz), **4-Corner Pinning WebGL** y carga de **PNG transparente / Video MP4-WebM**.
4. **Smart Car Masking:** Cámara + 4 marcadores + homografía 2D + `@mediapipe/tasks-vision` + Modo Experimental Fondo vs Grilla + paralaje (`Offset X/Y`, `Expandir/Contraer`, `Feather`) + editor manual.
5. **Modo Director:** Acumulador de Larga Exposición, Giroscopio IMU, Control por Voz en español, Bracketing 30/60/100%, Secuenciador Multi-Pasada con audio, Presets y Log de Sesión para Photoshop.
