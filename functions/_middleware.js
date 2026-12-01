export async function onRequest(context) {
  const url = new URL(context.request.url);
  const originalHostname = url.hostname;

  let removedTrackingParams = false;

  for (const key of Array.from(url.searchParams.keys())) {
    if (key === "_gl" || key.startsWith("_ga")) {
      url.searchParams.delete(key);
      removedTrackingParams = true;
    }
  }

  if (originalHostname.endsWith(".")) {
    url.hostname = originalHostname.slice(0, -1);
    return Response.redirect(url.toString(), 308);
  }

  if (url.pathname === "/teapot.html") {
    url.pathname = "/teapot";
    return Response.redirect(url.toString(), 308);
  }

  if (url.pathname.startsWith("/mobile-Tools/")) {
    url.pathname = url.pathname.replace(/^\/mobile-Tools\//, "/tools/");
    return Response.redirect(url.toString(), 308);
  }

  const userAgent = context.request.headers.get("User-Agent") || "";

  const isMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Windows Phone|Opera Mini|Opera Mobi|Mobile|Tablet|Kindle|Silk|PlayBook|BB10|Bada|Tizen|Symbian|MeeGo|Maemo|Palm|Fennec|Minimo|NetFront|Blazer|Dolfin|Dolphin|Skyfire|Zune|UC Browser|UCWEB|Nokia|Samsung|LG-|SonyEricsson|Motorola|Huawei|Xiaomi|Redmi|POCO|OPPO|OnePlus|Vivo|HTC|Lenovo|Pixel|AvantGo|Midp|MMP|J2ME|WAP|UP\.Browser|UP\.Link|Teleca|SEMC|SIE-|Sagem|Vodafone|KDDI|DoCoMo|SoftBank|J-PHONE|MOT-|NEC-|Pantech|Sharp|Kyocera|FOMA|i-mode|mobile.+firefox|Firefox.+Mobile|Puffin.*[APIT]|(?:hpw|web)OS|(?:android|bb\d+|meego).+mobile|ip(?:hone|od|ad)|(?:opera m(?:ob|in)i)|(?:windows ce|windows mobile)|(?:phone|smartphone|mobile safari)/i.test(
      userAgent
    );

  const isIPad =
    /Macintosh/i.test(userAgent) &&
    /AppleWebKit/i.test(userAgent);

  const isTablet =
    /Tablet|iPad/i.test(userAgent) || isIPad;

  if (
    originalHostname === "www.m.hamuzon-jp.f5.si" ||
    originalHostname === "m.hamuzon-jp.f5.si"
  ) {
    if (isMobile || isIPad || isTablet) {
      if (originalHostname === "www.m.hamuzon-jp.f5.si") {
        url.hostname = "m.hamuzon-jp.f5.si";
        return Response.redirect(url.toString(), 307);
      }
    } else {
      url.hostname = "hamuzon-jp.f5.si";
      return Response.redirect(url.toString(), 307);
    }
  }

  if (removedTrackingParams) {
    return Response.redirect(url.toString(), 308);
  }

  return context.next();
}
