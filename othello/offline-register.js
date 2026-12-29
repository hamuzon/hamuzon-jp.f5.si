(() => {
  if (!("serviceWorker" in navigator)) return;
  const isLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (location.protocol !== "https:" && !isLocal) return;

  const scriptUrl = document.currentScript && document.currentScript.src;
  const baseUrl = scriptUrl ? new URL("./", scriptUrl) : new URL("./", location.href);

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(new URL("sw.js", baseUrl), { scope: baseUrl.pathname })
      .then((registration) => {
        registration.update().catch(() => {});
      })
      .catch(() => {});
  });
})();
