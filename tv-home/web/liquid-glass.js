/* Golden Glass optical dock.
 * The dock samples the current still scene into a small texture and refracts that image in WebGL.
 * This is deliberately a one-shot render on scene/layout changes (not a full-screen live shader),
 * so older ARM TV hardware does not pay a continuous GPU cost. Moving-video backgrounds use the
 * CSS glass fallback instead.
 */
(function () {
  "use strict";

  var canvas, gl, program, texture, sourceCanvas, sourceCtx, enabled = false, ready = false;
  var apps, grid, observer, sceneObserver, resizeTimer = 0, renderQueued = false;
  var loc = {};
  var MAX_TEXTURE = 1280;

  function shader(type, source) {
    var s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var message = gl.getShaderInfoLog(s) || "shader compile failed";
      gl.deleteShader(s);
      throw new Error(message);
    }
    return s;
  }

  function initGL() {
    if (gl) return true;
    try {
      gl = canvas.getContext("webgl", {
        alpha: false, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: false, preserveDrawingBuffer: false
      }) || canvas.getContext("experimental-webgl");
      if (!gl) return false;

      var vs = shader(gl.VERTEX_SHADER,
        "attribute vec2 a_position;\n" +
        "varying vec2 v_uv;\n" +
        "void main(){ v_uv=a_position*0.5+0.5; gl_Position=vec4(a_position,0.0,1.0); }\n");

      var fs = shader(gl.FRAGMENT_SHADER,
        "precision mediump float;\n" +
        "varying vec2 v_uv;\n" +
        "uniform sampler2D u_scene;\n" +
        "uniform vec2 u_rect;\n" +
        "uniform vec2 u_size;\n" +
        "uniform vec2 u_viewport;\n" +
        "void main(){\n" +
        "  float radius=0.115;\n" +
        "  vec2 rr=vec2(radius*u_size.y/u_size.x,radius);\n" +
        "  vec2 q=abs(v_uv-0.5)-(vec2(0.5)-rr);\n" +
        "  float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-radius;\n" +
        "  if(d>0.0) discard;\n" +
        "  vec2 screenTop=vec2((u_rect.x+v_uv.x*u_size.x)/u_viewport.x,\n" +
        "    (u_rect.y+(1.0-v_uv.y)*u_size.y)/u_viewport.y);\n" +
        "  vec2 uv=vec2(screenTop.x,1.0-screenTop.y);\n" +
        "  vec2 local=v_uv-0.5;\n" +
        "  float centre=1.0-smoothstep(0.06,0.72,length(local));\n" +
        "  vec2 panel=u_size/u_viewport;\n" +
        "  vec2 bend=local*panel*0.010*centre;\n" +
        "  vec2 ripple=vec2(sin(v_uv.y*19.0)*0.0011,cos(v_uv.x*17.0)*0.0009)*panel;\n" +
        "  vec2 refract=clamp(uv+bend+ripple,0.001,0.999);\n" +
        "  float dispersion=0.0008*centre;\n" +
        "  float red=texture2D(u_scene,clamp(refract+vec2(dispersion,0.0),0.001,0.999)).r;\n" +
        "  float green=texture2D(u_scene,refract).g;\n" +
        "  float blue=texture2D(u_scene,clamp(refract-vec2(dispersion,0.0),0.001,0.999)).b;\n" +
        "  vec3 colour=vec3(red,green,blue);\n" +
        "  colour=mix(colour,vec3(0.73,0.81,0.91),0.105);\n" +
        "  colour*=0.91;\n" +
        "  float edge=1.0-smoothstep(0.0,0.038,-d);\n" +
        "  float top=smoothstep(0.72,0.99,v_uv.y)*(0.55+0.45*(1.0-abs(v_uv.x-0.5)*2.0));\n" +
        "  float glint=pow(max(0.0,1.0-distance(v_uv,vec2(0.16,0.91))),13.0);\n" +
        "  colour+=vec3(0.90,0.96,1.0)*(edge*0.16+top*0.075+glint*0.14);\n" +
        "  colour+=vec3(0.20,0.36,0.56)*edge*0.045;\n" +
        "  gl_FragColor=vec4(colour,1.0);\n" +
        "}\n");

      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, "a_position");
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "program link failed");

      gl.useProgram(program);
      var buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1,-1, 1,-1, -1,1, 1,1
      ]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(gl.getUniformLocation(program, "u_scene"), 0);
      loc.rect = gl.getUniformLocation(program, "u_rect");
      loc.size = gl.getUniformLocation(program, "u_size");
      loc.viewport = gl.getUniformLocation(program, "u_viewport");
      return true;
    } catch (e) {
      ready = false;
      if (canvas) canvas.style.display = "none";
      document.documentElement.classList.remove("liquid-glass-ready");
      gl = null;
      return false;
    }
  }

  function cover(ctx, img, w, h) {
    if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return false;
    var scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    var dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return true;
  }

  function activeStill() {
    var scene = document.querySelector("#scenes .scene.on");
    if (scene) {
      var video = scene.querySelector("video.svid");
      if (video && !video.paused && video.currentTime > 0) return null;
      var bg = scene.querySelector("img.sbg");
      if (bg && bg.complete && bg.naturalWidth) return { bg: bg, fg: scene.querySelector("img.fg") };
    }
    var fullVideo = document.getElementById("bgvid");
    if (fullVideo && !fullVideo.paused && fullVideo.currentTime > 0) return null;
    var classic = document.querySelector("#bg img.on");
    return classic && classic.complete && classic.naturalWidth ? { bg: classic, fg: null } : null;
  }

  function layout() {
    if (!canvas || !apps || !grid) return null;
    var a = apps.getBoundingClientRect(), r = grid.getBoundingClientRect();
    if (!r.width || !r.height || !window.innerWidth || !window.innerHeight) return null;
    var dpr = Math.min(1, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    canvas.style.left = (r.left - a.left) + "px";
    canvas.style.top = (r.top - a.top) + "px";
    canvas.style.width = r.width + "px";
    canvas.style.height = r.height + "px";
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function render() {
    renderQueued = false;
    if (!enabled || !canvas || !grid || !layout()) return;
    var rect = layout(), still = activeStill();
    if (!still || !initGL()) {
      ready = false;
      canvas.style.display = "none";
      document.documentElement.classList.remove("liquid-glass-ready");
      return;
    }

    var vw = Math.max(1, Math.round(window.innerWidth));
    var vh = Math.max(1, Math.round(window.innerHeight));
    var scale = Math.min(1, MAX_TEXTURE / vw);
    var tw = Math.max(1, Math.round(vw * scale));
    var th = Math.max(1, Math.round(vh * scale));
    if (!sourceCanvas) {
      sourceCanvas = document.createElement("canvas");
      sourceCtx = sourceCanvas.getContext("2d");
    }
    if (sourceCanvas.width !== tw || sourceCanvas.height !== th) {
      sourceCanvas.width = tw;
      sourceCanvas.height = th;
    }
    sourceCtx.clearRect(0, 0, tw, th);
    if (!cover(sourceCtx, still.bg, tw, th)) return;
    if (still.fg && still.fg.complete && still.fg.naturalWidth) cover(sourceCtx, still.fg, tw, th);

    try {
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.rect, rect.left, rect.top);
      gl.uniform2f(loc.size, rect.width, rect.height);
      gl.uniform2f(loc.viewport, vw, vh);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ready = true;
      canvas.style.display = "block";
      document.documentElement.classList.add("liquid-glass-ready");
    } catch (e) {
      ready = false;
      canvas.style.display = "none";
      document.documentElement.classList.remove("liquid-glass-ready");
    }
  }

  function schedule() {
    if (renderQueued) return;
    renderQueued = true;
    window.requestAnimationFrame(render);
  }

  function setEnabled(value) {
    enabled = !!value;
    if (!canvas) return;
    if (!enabled) {
      canvas.style.display = "none";
      ready = false;
      document.documentElement.classList.remove("liquid-glass-ready");
    } else schedule();
  }

  function init() {
    apps = document.getElementById("apps-section");
    grid = document.getElementById("grid");
    if (!apps || !grid) return;
    canvas = document.createElement("canvas");
    canvas.className = "liquid-glass-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.display = "none";
    apps.insertBefore(canvas, grid);

    if (window.MutationObserver) {
      observer = new MutationObserver(function (records) {
        var needsLayout = records.some(function (r) { return r.type === "childList" || r.attributeName === "style"; });
        if (needsLayout) schedule();
      });
      observer.observe(grid, { childList: true, attributes: true, attributeFilter: ["style"] });

      var scenes = document.getElementById("scenes");
      if (scenes) {
        sceneObserver = new MutationObserver(schedule);
        sceneObserver.observe(scenes, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "src"] });
      }
      var rootObserver = new MutationObserver(function () {
        setEnabled(document.documentElement.classList.contains("liquid-glass"));
      });
      rootObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    }
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(schedule, 120);
    });
    setEnabled(document.documentElement.classList.contains("liquid-glass"));
    schedule();
  }

  window.LiquidGlass = { init: init, setEnabled: setEnabled, refresh: schedule, ready: function () { return ready; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
