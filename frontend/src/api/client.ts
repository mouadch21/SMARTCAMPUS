export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface LoginResponse {
  token: string;
  tokenType: string;
}

export interface Room {
  id: number;
  name: string;
  capacity: number;
  equipment: string[];
}

export interface Reservation {
  id: number;
  roomId: number;
  roomName: string;
  roomCapacity?: number;
  date: string;
  timeSlot: string;
}

async function request(path: string, init?: RequestInit): Promise<string> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "Serveur injoignable. Réessayez dans un instant.");
  }
  const text = await response.text();
  if (!response.ok) {
    throw new ApiError(response.status, text || `Erreur ${response.status}`);
  }
  return text;
}

async function getJsonArray<T>(
  path: string,
  token: string,
  guard: (value: unknown) => value is T,
): Promise<T[]> {
  const text = await request(path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  if (!Array.isArray(data) || !data.every(guard)) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return data;
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  return JSON.parse(await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  }));
}

export async function register(email: string, password: string): Promise<void> {
  await request("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function changePassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await request("/api/auth/password", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export interface ForgotPasswordResult {
  message: string;
  resetToken?: string;
}

export async function forgotPassword(email: string): Promise<ForgotPasswordResult> {
  const text = await request("/api/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = parseJson(text);
  if (typeof data !== "object" || data === null) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  const result = data as Record<string, unknown>;
  if (typeof result.message !== "string"
    || (result.resetToken !== undefined && typeof result.resetToken !== "string")) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return {
    message: result.message,
    resetToken: typeof result.resetToken === "string" ? result.resetToken : undefined,
  };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await request("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function listRooms(token: string): Promise<Room[]> {
  return getJsonArray("/api/rooms", token, isRoom);
}

export async function listMyReservations(token: string): Promise<Reservation[]> {
  return getJsonArray("/api/reservations", token, isReservation);
}

export async function cancelReservation(token: string, id: number): Promise<void> {
  await request(`/api/reservations/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface RoomAvailability {
  roomId: number;
  date: string;
  bookedSlots: string[];
}

export async function getRoomAvailability(
  token: string,
  roomId: number,
  date: string,
  excludeReservationId?: number,
): Promise<RoomAvailability> {
  const exclude = excludeReservationId === undefined
    ? ""
    : `&excludeReservationId=${excludeReservationId}`;
  const text = await request(
    `/api/rooms/${roomId}/availability?date=${encodeURIComponent(date)}${exclude}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  if (!isRoomAvailability(data)) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return data;
}

export interface CreateReservationInput {
  roomId: number;
  date: string;
  timeSlot: string;
}

export async function createReservation(
  token: string,
  input: CreateReservationInput,
): Promise<Reservation> {
  const text = await request("/api/reservations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseReservation(text);
}

export async function updateReservation(
  token: string,
  id: number,
  input: CreateReservationInput,
): Promise<Reservation> {
  const text = await request(`/api/reservations/${id}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseReservation(text);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
}

function parseReservation(text: string): Reservation {
  const data = parseJson(text);
  if (!isReservation(data)) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return data;
}

function parseRoom(text: string): Room {
  const data = parseJson(text);
  if (!isRoom(data)) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return data;
}

function parseAdminUser(text: string): AdminUser {
  const data = parseJson(text);
  if (!isAdminUser(data)) {
    throw new ApiError(200, "Réponse invalide du serveur.");
  }
  return data;
}

export interface AdminUser {
  id: number;
  email: string;
  role: string;
  active: boolean;
  locked: boolean;
  lockedUntil: string | null;
  failedLoginAttempts: number;
}

export interface AdminReservation {
  id: number;
  ownerEmail: string;
  roomId: number;
  roomName: string;
  date: string;
  timeSlot: string;
}

export interface RoomInput {
  name: string;
  capacity: number;
  equipment: string[];
}

export async function listAdminUsers(token: string): Promise<AdminUser[]> {
  return getJsonArray("/api/admin/users", token, isAdminUser);
}

export async function unlockUser(token: string, id: number): Promise<AdminUser> {
  const text = await request(`/api/admin/users/${id}/unlock`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseAdminUser(text);
}

export async function setUserActive(
  token: string,
  id: number,
  active: boolean,
): Promise<AdminUser> {
  const text = await request(`/api/admin/users/${id}/${active ? "activate" : "deactivate"}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseAdminUser(text);
}

export async function listAdminReservations(token: string): Promise<AdminReservation[]> {
  return getJsonArray("/api/admin/reservations", token, isAdminReservation);
}

export async function createRoom(token: string, input: RoomInput): Promise<Room> {
  const text = await request("/api/admin/rooms", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseRoom(text);
}

export async function updateRoom(token: string, id: number, input: RoomInput): Promise<Room> {
  const text = await request(`/api/admin/rooms/${id}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return parseRoom(text);
}

export async function deleteRoom(token: string, id: number): Promise<void> {
  await request(`/api/admin/rooms/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

function isAdminUser(value: unknown): value is AdminUser {
  if (typeof value !== "object" || value === null) return false;
  const u = value as Record<string, unknown>;
  return typeof u.id === "number"
    && typeof u.email === "string"
    && typeof u.role === "string"
    && typeof u.active === "boolean"
    && typeof u.locked === "boolean"
    && (u.lockedUntil === null || typeof u.lockedUntil === "string")
    && typeof u.failedLoginAttempts === "number";
}

function isAdminReservation(value: unknown): value is AdminReservation {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return typeof r.id === "number"
    && typeof r.ownerEmail === "string"
    && typeof r.roomId === "number"
    && typeof r.roomName === "string"
    && typeof r.date === "string"
    && typeof r.timeSlot === "string";
}

function isRoom(value: unknown): value is Room {
  if (typeof value !== "object" || value === null) return false;
  const room = value as Record<string, unknown>;
  return typeof room.id === "number"
    && typeof room.name === "string"
    && typeof room.capacity === "number"
    && Array.isArray(room.equipment)
    && room.equipment.every((item) => typeof item === "string");
}

function isRoomAvailability(value: unknown): value is RoomAvailability {
  if (typeof value !== "object" || value === null) return false;
  const a = value as Record<string, unknown>;
  return typeof a.roomId === "number"
    && typeof a.date === "string"
    && Array.isArray(a.bookedSlots)
    && a.bookedSlots.every((slot) => typeof slot === "string");
}

function isReservation(value: unknown): value is Reservation {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return typeof r.id === "number"
    && typeof r.roomId === "number"
    && typeof r.roomName === "string"
    && (r.roomCapacity === undefined || typeof r.roomCapacity === "number")
    && typeof r.date === "string"
    && typeof r.timeSlot === "string";
}
