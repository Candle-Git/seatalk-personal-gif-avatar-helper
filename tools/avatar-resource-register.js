  // Shared by two private page functions. No service object is exposed on window.
  function resourceUrl(fileUrl, id) {
    const url = new URL(fileUrl(id));
    if (url.origin !== "https://f.haiserve.com" || url.username || url.password || url.hash ||
        url.pathname !== "/download/" + id) throw Error("RESOURCE_SERVICE_MISSING");
    return url;
  }
  async function registerAvatarResource(services, gifId, signal) {
    const origin = resourceUrl(services.fileUrl, gifId).origin;
    const url = new URL("/refresh/", origin);
    url.searchParams.set("trace_id", Array.from(crypto.getRandomValues(new Uint32Array(2)),
      value => value.toString(16).padStart(8, "0")).join(""));
    const response = await fetch(url.href, {
      method: "POST", mode: "cors", cache: "no-cache", credentials: "omit",
      headers: { "Content-Type": "application/x-www-form-urlencoded", fid: gifId },
      body: new URLSearchParams({ userid: String(services.session.userId),
        token: services.session.fileServerToken, app: "11", from: "3" }).toString(),
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    });
    let data;
    try {
      data = await response.json();
      if (!data || Array.isArray(data) || typeof data !== 'object') throw Error('INVALID_REPLY');
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
      // Keep the status of non-JSON error pages without retaining the body.
      throw Object.assign(Error('INVALID_REPLY'), { httpStatus: response.status });
    }
    return { httpStatus: response.status, errorCode: data.ErrorCode ?? null, fileName: data.FileName };
  }
