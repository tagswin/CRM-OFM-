export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const STATUS: Record<number, string> = {
  400: "La demande est invalide",
  401: "Veuillez vous reconnecter",
  403: "Vous n'avez pas accès à cette action",
  404: "Élément introuvable",
  429: "Trop de demandes, veuillez patienter",
  500: "Une erreur est survenue, réessayez",
};

export async function api<T>(path: string, opts?: { method?: string; body?: unknown; form?: FormData }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts?.method || (opts?.body || opts?.form ? "POST" : "GET"),
      headers: opts?.form ? undefined : { "Content-Type": "application/json" },
      body: opts?.form ? opts.form : opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError("Erreur réseau", 0);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new ApiError(data.error || STATUS[res.status] || "Une erreur est survenue, réessayez", res.status);
  }
  return data as T;
}
