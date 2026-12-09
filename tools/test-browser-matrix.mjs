#!/usr/bin/env node
/**
 * Local browser matrix: Chrome, Edge and Brave, headed by default.
 *
 * Usage:
 *   node tools/test-browser-matrix.mjs dist/CAD_Inspector_V0.9.0.html
 *   node tools/test-browser-matrix.mjs dist/CAD_Inspector_V0.9.0.html "test-data/large-test-model.stp"
 *
 * Environment:
 *   BROWSER_MATRIX=chrome,edge,brave   subset to run
 *   HEADLESS=1                         run headless instead of headed
 *   BROWSER_PATH_CHROME / _EDGE / _BRAVE override executables
 *
 * Firefox and Safari are intentionally not part of this local matrix.
 */
import path from "node:path";
import fs from "node:fs";
import { chromium } from "playwright-core";
import { imageDiff, imageStats } from "./png-stats.mjs";

const root = path.resolve(import.meta.dirname, "..");
const htmlPath = path.resolve(root, process.argv[2] || "dist/CAD_Inspector_V0.9.0.html");
const stepPath = process.argv[3] ? path.resolve(root, process.argv[3]) : (process.env.CAD_TEST_MODEL ? path.resolve(process.env.CAD_TEST_MODEL) : null);
const headless = process.env.HEADLESS === "1";
const only = (process.env.BROWSER_MATRIX || "chrome,edge,brave").split(",").map((s) => s.trim()).filter(Boolean);

const browsers = {
  chrome: {
    label: "Chrome",
    executablePath: process.env.BROWSER_PATH_CHROME || "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  },
  edge: {
    label: "Edge",
    executablePath: process.env.BROWSER_PATH_EDGE || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  },
  brave: {
    label: "Brave",
    executablePath: process.env.BROWSER_PATH_BRAVE || "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  },
};

const results = [];
for (const name of only) {
  const config = browsers[name];
  if (!config) {
    results.push({ browser: name, ok: false, error: "Unknown browser" });
    continue;
  }
  results.push(await runBrowser(name, config));
}

console.log(JSON.stringify({ html: path.basename(htmlPath), headless, step: stepPath ? path.basename(stepPath) : null, results }, null, 2));
if (results.some((r) => !r.ok)) process.exitCode = 1;

async function runBrowser(name, config) {
  const errors = [];
  const consoleErrors = [];
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: config.executablePath,
      headless,
      args: [
        "--allow-file-access-from-files",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
      ],
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await page.goto(new URL(`file:///${htmlPath.replaceAll("\\", "/")}`).href, { waitUntil: "load" });
    await page.click("#sampleModel");
    await page.waitForFunction(() => /faces .* triangles/i.test(document.querySelector("#status")?.textContent || ""), null, { timeout: 120000 });
    await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(500);

    const box = await page.locator("#viewport").boundingBox();
    const click = (x, y) => page.mouse.click(box.x + x, box.y + y);
    const props = () => page.locator("#props").textContent();
    const result = () => page.locator("#measureResult5").textContent();
    const snap = (key) => page.click(`#snapButtons7 [data-snap="${key}"]`);
    const canvasShot = () => page.locator("#viewport").screenshot();
    const resetIso = async () => {
      await page.selectOption("#views022", "iso");
      await page.waitForTimeout(250);
    };
    const dragCanvas = async () => {
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 70, y + 18, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(450);
    };
    const glError = () => page.evaluate(() => {
      const canvas = document.querySelector("#viewport");
      const gl = canvas.getContext("webgl2");
      return gl ? gl.getError() : -1;
    });
    const neutral = async () => {
      await page.mouse.move(5, 5);
      await page.waitForTimeout(250);
    };

    const device = await page.evaluate(() => {
      const canvas = document.querySelector("#viewport");
      const gl = canvas.getContext("webgl2");
      const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      return {
        webgl2: !!gl,
        version: gl && gl.getParameter(gl.VERSION),
        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : null,
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        dpr: devicePixelRatio,
      };
    });

    // WCS cycle: off -> depth -> front -> off, Shift+click from front.
    const wcsState = () => page.evaluate(() => ({
      badge: document.querySelector("#wcs025Badge").textContent,
      aria: document.querySelector("#wcs025Btn").getAttribute("aria-pressed"),
      mode: document.querySelector("#wcs025Btn").dataset.mode,
      group: document.querySelector("#wcs025").getAttribute("visibility"),
      axis: document.querySelector("#wcs025X").getAttribute("visibility"),
    }));
    const wcsDefault = await wcsState();
    await page.click("#wcs025Btn");
    await page.waitForTimeout(250);
    const wcsDepth = await wcsState();
    await page.click("#wcs025Btn");
    await page.waitForTimeout(250);
    const wcsFront = await wcsState();
    await page.keyboard.down("Shift");
    await page.click("#wcs025Btn");
    await page.keyboard.up("Shift");
    await page.waitForTimeout(250);
    const wcsOff = await wcsState();

    // Collapsible snap palette.
    const collapseExpanded = await page.evaluate(() => ({
      hidden: document.querySelector("#snapBody7").hidden,
      panel: document.querySelector("#snapPanel7").classList.contains("collapsed"),
      arrow: document.querySelector("#snapCollapse7").textContent,
      expanded: document.querySelector("#snapCollapse7").getAttribute("aria-expanded"),
    }));
    await page.click("#snapCollapse7");
    await page.waitForTimeout(150);
    const collapseCollapsed = await page.evaluate(() => ({
      hidden: document.querySelector("#snapBody7").hidden,
      panel: document.querySelector("#snapPanel7").classList.contains("collapsed"),
      arrow: document.querySelector("#snapCollapse7").textContent,
      expanded: document.querySelector("#snapCollapse7").getAttribute("aria-expanded"),
    }));
    await page.click("#snapCollapse7");
    await page.waitForTimeout(150);
    const collapseRestored = await page.evaluate(() => ({
      hidden: document.querySelector("#snapBody7").hidden,
      arrow: document.querySelector("#snapCollapse7").textContent,
    }));

    // Inspect: Body, Face, Edge.
    await click(580, 180);
    await page.waitForTimeout(500);
    const body = await props();
    await page.click("#clearMeasure5");
    await snap("face");
    await click(580, 180);
    await page.waitForTimeout(500);
    const face = await props();
    await snap("face");
    await snap("edge");
    await click(788.7136, 638.3732);
    await page.waitForTimeout(700);
    const edge = await props();

    // Local Radius on a cylinder surface away from edges.
    await page.selectOption("#measureMode5", "radius");
    await page.waitForTimeout(250);
    const radiusPanel = await page.evaluate(() => ({
      title: document.querySelector("#snapTitleText7").textContent,
      count: document.querySelector("#snapCount7").textContent,
    }));
    await click(640, 540);
    await page.waitForTimeout(800);
    const radiusFace = await result();

    // Surface normal and World axes.
    await page.selectOption("#measureMode5", "angle");
    await page.waitForTimeout(250);
    await page.click("#snapNone7");
    await page.click('#snapAngleButtons7 [data-snap="normal"]');
    await click(640, 540);
    await page.waitForTimeout(800);
    const normal = await result();
    await page.click("#clearMeasure5");
    await page.click("#snapNone7");
    await page.click("#snapWorldToggle7");
    const worldOpened = await page.evaluate(() => ({
      row: !document.querySelector("#snapWorld7").hidden,
      graphic: document.querySelector("#worldAxes7").getAttribute("visibility"),
    }));
    await page.click('#snapWorld7 [data-world="0"]');
    await page.waitForTimeout(500);
    const world = {
      text: await result(),
      graphic: await page.locator("#worldAxes7").getAttribute("visibility"),
    };
    await page.click("#clearMeasure5");
    const worldClosed = await page.evaluate(() => ({
      row: document.querySelector("#snapWorld7").hidden,
      expanded: document.querySelector("#snapWorldToggle7").getAttribute("aria-expanded"),
      graphic: document.querySelector("#worldAxes7").getAttribute("visibility"),
    }));

    // Two-point direction guide and cleanup.
    await page.click("#snapDirection7");
    await page.waitForTimeout(150);
    const guideShown = await page.evaluate(() => !document.querySelector("#guide7").hidden &&
      /first point/i.test(document.querySelector("#guideText7").textContent));
    await page.click("#guideCancel7");
    await page.waitForTimeout(150);
    const directionClosed = await page.evaluate(() => ({
      guide: document.querySelector("#guide7").hidden,
      preview: document.querySelector("#directionPreview7").getAttribute("visibility"),
      refs: document.querySelector("#directionRefs7").getAttribute("visibility"),
      refLine: document.querySelector("#angleRefLines036").getAttribute("visibility"),
    }));

    // Rotation regression: WCS must never steal mesh attributes or leave graphics.
    await resetIso();
    await dragCanvas();
    await neutral();
    const wcsOffRotShot = await canvasShot();
    await page.click("#wcs025Btn");
    await page.waitForTimeout(250);
    await resetIso();
    await dragCanvas();
    await neutral();
    const wcsDepthRotShot = await canvasShot();
    const wcsDepthGlError = await glError();
    await page.click("#wcs025Btn");
    await page.waitForTimeout(250);
    await resetIso();
    await dragCanvas();
    await neutral();
    const wcsFrontRotShot = await canvasShot();
    const wcsFrontGlError = await glError();
    await page.keyboard.down("Shift");
    await page.click("#wcs025Btn");
    await page.keyboard.up("Shift");
    await page.waitForTimeout(250);
    await resetIso();
    await dragCanvas();
    await neutral();
    const wcsOffAfterRotShot = await canvasShot();
    const wcsOffAfterGlError = await glError();
    const shotPrefix = path.join(root, "build", `wcs-rotation-${name}-${headless ? "headless" : "headed"}`);
    fs.writeFileSync(`${shotPrefix}-off.png`, wcsOffRotShot);
    fs.writeFileSync(`${shotPrefix}-depth.png`, wcsDepthRotShot);
    fs.writeFileSync(`${shotPrefix}-front.png`, wcsFrontRotShot);
    fs.writeFileSync(`${shotPrefix}-after.png`, wcsOffAfterRotShot);
    const wcsClean = await page.evaluate(() => {
      const ids = ["wcs025Origin", "wcs025Label", "wcs025X", "wcs025Y", "wcs025Z"];
      const group = document.querySelector("#wcs025");
      return {
        display: group.getAttribute("display"),
        visibility: group.getAttribute("visibility"),
        parts: ids.map((id) => {
          const el = document.getElementById(id);
          return { visibility: el.getAttribute("visibility"), x: el.getAttribute("x"), cx: el.getAttribute("cx") };
        }),
      };
    });
    const wcsOffRotStats = imageStats(wcsOffRotShot);
    const wcsDepthRotStats = imageStats(wcsDepthRotShot);
    const wcsFrontRotStats = imageStats(wcsFrontRotShot);
    const wcsOffAfterRotStats = imageStats(wcsOffAfterRotShot);
    const wcsOffRotDiff = imageDiff(wcsOffRotShot, wcsOffAfterRotShot);
    const wcsRotationOk = wcsOffRotStats.litFraction > 0.01 &&
      wcsDepthRotStats.litFraction >= wcsOffRotStats.litFraction * 0.8 &&
      wcsFrontRotStats.litFraction >= wcsOffRotStats.litFraction * 0.8 &&
      wcsOffAfterRotStats.litFraction >= wcsOffRotStats.litFraction * 0.9;
    const wcsCleanOk = wcsClean.display === "none" && wcsClean.visibility === "hidden" &&
      wcsClean.parts.every((part) => part.visibility === "hidden" && part.x === null && part.cx === null) &&
      wcsOffRotDiff.meanDiff < 0.5 && wcsOffRotDiff.changedFraction < 0.005;
    const wcsGlOk = wcsDepthGlError === 0 && wcsFrontGlError === 0 && wcsOffAfterGlError === 0;

    // Dynamic sections: default off, X clipping, cleanup, no GL errors.
    const sectionsState = () => page.evaluate(() => ({
      badge: document.querySelector("#sections080Badge").textContent,
      aria: document.querySelector("#sections080Btn").getAttribute("aria-pressed"),
      summary: document.querySelector("#sections080Summary").textContent,
      checked: document.querySelector("#sections080xOn").checked,
      cap: document.querySelector("#sections080Cap").checked,
      capDisabled: document.querySelector("#sections080Cap").disabled,
      stencilBits: document.querySelector("#viewport").getContext("webgl2").getParameter(document.querySelector("#viewport").getContext("webgl2").STENCIL_BITS),
    }));
    const sectionsDefault = await sectionsState();
    await page.click("#sections080Btn");
    await page.waitForTimeout(150);
    await page.check("#sections080xOn");
    await page.waitForTimeout(200);
    const sectionsActive = await sectionsState();
    await page.click("#sections080Close");
    await page.waitForTimeout(300);
    await neutral();
    const sectionsShot = await canvasShot();
    const sectionsGlError = await glError();
    const sectionsChanged = imageDiff(wcsOffRotShot, sectionsShot);
    await page.click("#sections080Btn");
    await page.waitForTimeout(150);
    await page.uncheck("#sections080Cap");
    await page.waitForTimeout(200);
    await page.click("#sections080Close");
    await page.waitForTimeout(300);
    await neutral();
    const sectionsNoCapShot = await canvasShot();
    const sectionsCapChanged = imageDiff(sectionsShot, sectionsNoCapShot);
    await page.click("#sections080Btn");
    await page.waitForTimeout(150);
    await page.check("#sections080Cap");
    await page.click("#sections080Clear");
    await page.waitForTimeout(200);
    const sectionsCleared = await sectionsState();
    await page.click("#sections080Close");
    await page.waitForTimeout(300);
    await neutral();
    const sectionsOffShot = await canvasShot();
    const sectionsOffDiff = imageDiff(wcsOffRotShot, sectionsOffShot);
    const sectionsOk = sectionsDefault.badge === "" && sectionsDefault.aria === "false" &&
      sectionsDefault.summary === "Off" && sectionsDefault.checked === false &&
      sectionsDefault.cap === true && sectionsDefault.capDisabled === false &&
      sectionsDefault.stencilBits > 0 &&
      sectionsActive.badge === "1" && sectionsActive.aria === "true" &&
      sectionsActive.summary === "1 active" && sectionsActive.checked === true &&
      sectionsActive.cap === true &&
      sectionsCleared.badge === "" && sectionsCleared.aria === "false" &&
      sectionsCleared.checked === false && sectionsCleared.cap === true &&
      sectionsChanged.changedFraction > 0.02 &&
      sectionsCapChanged.changedFraction > 0.01 &&
      sectionsOffDiff.meanDiff < 0.5 && sectionsOffDiff.changedFraction < 0.01 &&
      sectionsGlError === 0;

    let step = null;
    if (stepPath) {
      const started = Date.now();
      const stepName = path.basename(stepPath);
      await page.setInputFiles("#file", stepPath);
      await page.locator("#importQualityStart033").waitFor({ state: "visible", timeout: 1500 }).then(() => page.click("#importQualityStart033")).catch(() => undefined);
      await page.waitForFunction((name) => (document.querySelector("#status")?.textContent || "").includes(name), stepName, { timeout: 300000 });
      await page.waitForFunction(() => document.querySelector("#progress5")?.hidden, null, { timeout: 15000 }).catch(() => undefined);
      step = {
        ms: Date.now() - started,
        status: await page.locator("#status").textContent(),
      };
    }

    let stepCap = null;
    if (stepPath) {
      await neutral();
      const stepBase = await canvasShot();
      await page.click("#sections080Btn");
      await page.check("#sections080xOn");
      await page.waitForTimeout(250);
      await page.click("#sections080Close");
      await page.waitForTimeout(350);
      await neutral();
      const stepCapOn = await canvasShot();
      await page.click("#sections080Btn");
      await page.uncheck("#sections080Cap");
      await page.waitForTimeout(250);
      await page.click("#sections080Close");
      await page.waitForTimeout(350);
      await neutral();
      const stepCapOff = await canvasShot();
      const stepCapGl = await glError();
      await page.click("#sections080Btn");
      await page.check("#sections080Cap");
      await page.click("#sections080Clear");
      await page.waitForTimeout(200);
      await page.click("#sections080Close");
      await page.waitForTimeout(350);
      await neutral();
      const stepAfter = await canvasShot();
      stepCap = {
        onOff: imageDiff(stepCapOn, stepCapOff),
        cleanup: imageDiff(stepBase, stepAfter),
        glError: stepCapGl,
      };
    }

    const screenshot = path.join(root, "build", `browser-matrix-${name}-${headless ? "headless" : "headed"}.png`);
    await page.screenshot({ path: screenshot });

    const wcsOk = wcsDefault.badge === "" && wcsDefault.aria === "false" && wcsDefault.group === "hidden" &&
      wcsDepth.badge === "3D" && wcsDepth.aria === "true" && wcsDepth.mode === "depth" &&
      wcsDepth.group === "visible" && wcsDepth.axis === "visible" &&
      wcsFront.badge === "TOP" && wcsFront.aria === "true" && wcsFront.mode === "front" &&
      wcsFront.group === "visible" &&
      wcsOff.badge === "" && wcsOff.aria === "false" && wcsOff.group === "hidden";
    const collapseOk = collapseExpanded.hidden === false && collapseExpanded.panel === false &&
      collapseExpanded.arrow === "▴" && collapseExpanded.expanded === "true" &&
      collapseCollapsed.hidden === true && collapseCollapsed.panel === true &&
      collapseCollapsed.arrow === "▾" && collapseCollapsed.expanded === "false" &&
      collapseRestored.hidden === false && collapseRestored.arrow === "▴";
    const bodyOk = /^Body/.test(body) && /Topology/.test(body);
    const faceOk = /^Face B-Rep/.test(face);
    const edgeOk = /^Edge B-Rep/.test(edge);
    const radiusOk = radiusPanel.title === "⌖ Snap Radius" && radiusPanel.count === "3/3" && /Local Radius B-Rep/.test(radiusFace);
    const normalOk = /^A: Surface normal/.test(normal);
    const worldOk = /^A: World X axis/.test(world.text) && world.graphic === "visible";
    const worldClosedOk = worldOpened.row && worldOpened.graphic === "hidden" && worldClosed.row && worldClosed.expanded === "false" && worldClosed.graphic === "hidden";
    const directionOk = guideShown && directionClosed.guide && directionClosed.preview === "hidden" && directionClosed.refs === "hidden" && directionClosed.refLine === "hidden";
    const glRenderer = `${device.renderer || ""}`;
    const hardwareOk = headless ? true : !/SwiftShader|llvmpipe|Software/i.test(glRenderer);
    const stepOk = !step || (step.status || "").includes(path.basename(stepPath)) && /faces .* triangles/.test(step.status || "");
    const stepCapOk = !stepCap || (stepCap.onOff.changedFraction > 0.002 &&
      stepCap.cleanup.meanDiff < 0.5 && stepCap.cleanup.changedFraction < 0.01 &&
      stepCap.glError === 0);
    const ok = device.webgl2 && hardwareOk && wcsOk && wcsRotationOk && wcsCleanOk && wcsGlOk && sectionsOk && stepCapOk && collapseOk && bodyOk && faceOk && edgeOk && radiusOk && normalOk && worldOk && worldClosedOk && directionOk && stepOk && !errors.length && !consoleErrors.length;

    return {
      browser: name,
      label: config.label,
      ok,
      headless,
      version: await browser.version(),
      device,
      checks: { wcsOk, wcsRotationOk, wcsCleanOk, wcsGlOk, sectionsOk, stepCapOk, collapseOk, bodyOk, faceOk, edgeOk, radiusOk, normalOk, worldOk, worldClosedOk, directionOk, hardwareOk, stepOk },
      wcs: { wcsDefault, wcsDepth, wcsFront, wcsOff },
      sections: { sectionsDefault, sectionsActive, sectionsCleared, sectionsChanged, sectionsCapChanged, sectionsOffDiff, sectionsGlError, stepCap },
      wcsRotation: {
        offRotStats: wcsOffRotStats, depthRotStats: wcsDepthRotStats,
        frontRotStats: wcsFrontRotStats, offAfterRotStats: wcsOffAfterRotStats,
        offAfterDiff: wcsOffRotDiff, depthGlError: wcsDepthGlError,
        frontGlError: wcsFrontGlError, offAfterGlError: wcsOffAfterGlError,
        clean: wcsClean,
      },
      collapse: { collapseExpanded, collapseCollapsed, collapseRestored },
      texts: { body, face, edge, radiusFace, normal, world: world.text },
      worldOpened,
      worldClosed,
      directionClosed,
      guideShown,
      step,
      screenshot: path.relative(root, screenshot),
      errors,
      consoleErrors,
    };
  } catch (error) {
    return { browser: name, label: config.label, ok: false, headless, error: String(error?.stack || error), errors, consoleErrors };
  } finally {
    try { await browser?.close(); } catch (_) {}
  }
}
