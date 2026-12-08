const primaryOrigin = "https://heyjonas.pages.dev";

export default {
  fetch(request) {
    const url = new URL(request.url);
    const target = new URL(primaryOrigin);
    target.pathname = url.pathname;
    target.search = url.search;
    return Response.redirect(target.href, 301);
  },
};
