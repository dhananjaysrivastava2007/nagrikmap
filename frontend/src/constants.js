export const LUCKNOW_CENTER = [26.854, 80.9462];

export const LUCKNOW_WARDS = [
  { name: "Hazratganj", lat: 26.8505, lng: 80.9462 },
  { name: "Gomti Nagar", lat: 26.8542, lng: 81.0007 },
  { name: "Alambagh", lat: 26.8147, lng: 80.8975 },
  { name: "Indira Nagar", lat: 26.8821, lng: 80.9942 },
  { name: "Aliganj", lat: 26.8935, lng: 80.9416 },
  { name: "Mahanagar", lat: 26.8752, lng: 80.9532 },
  { name: "Rajajipuram", lat: 26.8467, lng: 80.8768 },
  { name: "Aminabad", lat: 26.8482, lng: 80.9277 },
  { name: "Chowk", lat: 26.8639, lng: 80.9082 },
  { name: "Jankipuram", lat: 26.9182, lng: 80.9424 },
  { name: "Vikas Nagar", lat: 26.8992, lng: 80.9612 },
  { name: "Ashiyana", lat: 26.7875, lng: 80.9041 },
  { name: "Chinhat", lat: 26.8744, lng: 81.0366 },
  { name: "Charbagh", lat: 26.8318, lng: 80.9218 },
  { name: "Gomti Nagar Ext", lat: 26.8275, lng: 81.0155 },
];

export const CATEGORIES = [
  { id: "pothole", department: "Roads", en: "Pothole / Road", hi: "गड्ढा / टूटी सड़क" },
  { id: "garbage", department: "Sanitation", en: "Garbage / Waste", hi: "कचरा / गंदगी" },
  { id: "waterlogging", department: "Water", en: "Waterlogging / Mud", hi: "जलभराव / कीचड़" },
  { id: "drain", department: "Water", en: "Drain / Sewer", hi: "नाली / सीवर" },
  { id: "streetlight", department: "Electricity", en: "Streetlight", hi: "स्ट्रीट लाइट" },
  { id: "other", department: "General", en: "Other", hi: "अन्य" },
];

export const DEPARTMENTS = ["Roads", "Sanitation", "Water", "Electricity", "General"];

export const STATUS_COLORS = {
  pending: {
    pin: "#DC2626",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
    dot: "bg-red-600",
  },
  in_progress: {
    pin: "#D97706",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
    dot: "bg-amber-500",
  },
  solved: {
    pin: "#15803D",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    dot: "bg-emerald-600",
  },
};

export function formatSlaCountdown(seconds, isSolved, lang = "en") {
  if (isSolved) return lang === "hi" ? "निस्तारित" : "Closed";
  if (seconds <= 0) {
    const overdueHrs = Math.max(1, Math.round(Math.abs(seconds) / 3600));
    return lang === "hi" ? `समय सीमा पार (${overdueHrs}h)` : `Overdue ${overdueHrs}h`;
  }
  const hrs = Math.floor(seconds / 3600);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const rem = hrs % 24;
    return `${days}d ${rem}h`;
  }
  const mins = Math.max(1, Math.floor((seconds % 3600) / 60));
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}
