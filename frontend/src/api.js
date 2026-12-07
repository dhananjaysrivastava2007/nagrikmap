const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export function apiUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `${API_BASE}${path}`;
}

export function getReporterId() {
  let id = localStorage.getItem("nagrik_reporter_id");
  if (!id) {
    id = "cit_" + Math.random().toString(36).slice(2, 10);
    localStorage.setItem("nagrik_reporter_id", id);
  }
  return id;
}

export function getAdminToken() {
  return localStorage.getItem("nagrik_admin_token") || "";
}

export function setAdminToken(token) {
  if (token) {
    localStorage.setItem("nagrik_admin_token", token);
  } else {
    localStorage.removeItem("nagrik_admin_token");
  }
}

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchComplaints(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== "all") {
      qs.set(k, String(v));
    }
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(apiUrl(`/api/complaints${suffix}`));
  return parseJson(res);
}

export async function fetchComplaintDetail(id) {
  const res = await fetch(apiUrl(`/api/complaints/${id}`));
  return parseJson(res);
}

export async function createComplaint(formData) {
  const res = await fetch(apiUrl("/api/complaints"), {
    method: "POST",
    body: formData,
  });
  return parseJson(res);
}

export async function upvoteComplaint(id) {
  const res = await fetch(apiUrl(`/api/complaints/${id}/upvote`), {
    method: "POST",
  });
  return parseJson(res);
}

export async function classifyVoiceText(transcript) {
  const res = await fetch(apiUrl("/api/voice/classify"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript }),
  });
  return parseJson(res);
}

export async function detectPhotoIssue(file) {
  const fd = new FormData();
  fd.append("photo", file);
  const res = await fetch(apiUrl("/api/vision/detect"), {
    method: "POST",
    body: fd,
  });
  return parseJson(res);
}

export async function fetchNotifications(reporterId, tickets = []) {
  const qs = new URLSearchParams();
  if (reporterId) qs.set("reporter_id", reporterId);
  if (tickets.length) qs.set("tickets", tickets.join(","));
  const res = await fetch(apiUrl(`/api/notifications?${qs.toString()}`));
  return parseJson(res);
}

export async function fetchTransparency() {
  const res = await fetch(apiUrl("/api/transparency"));
  return parseJson(res);
}

export async function adminLogin(username, password) {
  const res = await fetch(apiUrl("/api/admin/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return parseJson(res);
}

export async function fetchAdminStats() {
  const res = await fetch(apiUrl("/api/admin/stats"), {
    headers: { Authorization: `Bearer ${getAdminToken()}` },
  });
  return parseJson(res);
}

export async function adminUpdateComplaint(id, formData) {
  const res = await fetch(apiUrl(`/api/admin/complaints/${id}`), {
    method: "PATCH",
    headers: { Authorization: `Bearer ${getAdminToken()}` },
    body: formData,
  });
  return parseJson(res);
}

export async function runAdminCameraScan(cameraId, frameFile = null) {
  const fd = new FormData();
  fd.append("camera_id", cameraId);
  if (frameFile) {
    fd.append("frame", frameFile);
  }
  const res = await fetch(apiUrl("/api/admin/camera-scan"), {
    method: "POST",
    headers: { Authorization: `Bearer ${getAdminToken()}` },
    body: fd,
  });
  return parseJson(res);
}
