import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import "./ParticleJsContainer.css";
import { createDunesRenderer } from "./dunes/renderer.js";

/**
 * Full-screen animated background: a field of light particles over rolling dunes, drawn on the
 * GPU with WebGL2 (see ./dunes/renderer.js). The camera flies forward as the page scrolls and
 * scroll speed kicks dust off the surface. With prefers-reduced-motion it renders still frames.
 *
 * The CSS gradient behind the canvas is the fallback: if WebGL2 is unavailable, or the browser
 * would run it in software, the page simply shows the sky.
 *
 * The component has no props or state, so memo() keeps App's frequent re-renders (language,
 * session, site data) from ever reaching it; all work happens in the effect.
 */
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const ParticleJsContainer = () => {
    const canvasRef = useRef(null);
    const rendererRef = useRef(null);
    const scrollMax = useRef(0);

    // One MediaQueryList for the component's lifetime: its value and its change events.
    const motionQuery = useMemo(() => window.matchMedia(REDUCED_MOTION), []);

    // Scratch object handed to the renderer every frame (no allocation per frame).
    const scroll = useMemo(() => ({ y: 0, max: 0 }), []);
    const getScroll = useCallback(() => {
        scroll.y = window.scrollY;
        scroll.max = scrollMax.current;
        return scroll;
    }, [scroll]);

    // The scroll range only changes when the page or the window resizes, so it is measured then
    // instead of forcing a layout read on every frame.
    const measureScrollRange = useCallback(() => {
        scrollMax.current = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    }, []);

    const handleResize = useCallback(() => {
        measureScrollRange();
        rendererRef.current?.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    }, [measureScrollRange]);

    const handleScroll = useCallback(() => rendererRef.current?.invalidate(), []);

    const handleMotionChange = useCallback((event) => {
        rendererRef.current?.setReducedMotion(event.matches);
    }, []);

    const startRenderer = useCallback(() => {
        const renderer = createDunesRenderer(canvasRef.current, {
            reducedMotion: motionQuery.matches,
            getScroll,
        });
        rendererRef.current = renderer;
        if (renderer) {
            handleResize();
            renderer.start();
        }
    }, [motionQuery, getScroll, handleResize]);

    const stopRenderer = useCallback(() => {
        rendererRef.current?.dispose();
        rendererRef.current = null;
    }, []);

    // The GPU can take the context away (driver reset, too many tabs). Stop drawing, ask the
    // browser to give it back, and rebuild everything when it does.
    const handleContextLost = useCallback((event) => {
        event.preventDefault();
        stopRenderer();
    }, [stopRenderer]);

    useEffect(() => {
        const canvas = canvasRef.current;
        startRenderer();

        // The page height changes as content loads, without any window resize
        const sizeObserver = new ResizeObserver(measureScrollRange);
        sizeObserver.observe(document.body);
        sizeObserver.observe(document.documentElement);

        window.addEventListener("resize", handleResize);
        window.addEventListener("scroll", handleScroll, { passive: true });
        motionQuery.addEventListener("change", handleMotionChange);
        canvas.addEventListener("webglcontextlost", handleContextLost);
        canvas.addEventListener("webglcontextrestored", startRenderer);

        return () => {
            sizeObserver.disconnect();
            window.removeEventListener("resize", handleResize);
            window.removeEventListener("scroll", handleScroll);
            motionQuery.removeEventListener("change", handleMotionChange);
            canvas.removeEventListener("webglcontextlost", handleContextLost);
            canvas.removeEventListener("webglcontextrestored", startRenderer);
            stopRenderer();
        };
    }, [
        motionQuery, startRenderer, stopRenderer, measureScrollRange,
        handleResize, handleScroll, handleMotionChange, handleContextLost,
    ]);

    return (
        <div className="dune-scene" aria-hidden="true">
            <canvas ref={canvasRef} />
            <div className="dune-vignette" />
        </div>
    );
};

export default memo(ParticleJsContainer);
