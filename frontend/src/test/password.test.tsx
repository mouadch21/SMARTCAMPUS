import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth/AuthContext";
import { ApiError, changePassword, forgotPassword, resetPassword } from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    changePassword: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };
});

function jwt(exp: number, sub: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, "");
  return `${encode({ alg: "HS256" })}.${encode({ sub, exp })}.sig`;
}

function mount(path: string, authenticated = false) {
  if (authenticated) {
    sessionStorage.setItem(
      "smartcampus.token",
      jwt(Math.floor(Date.now() / 1000) + 3600, "yassine@smartcampus.ma"),
    );
  }
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(changePassword).mockReset();
  vi.mocked(forgotPassword).mockReset();
  vi.mocked(resetPassword).mockReset();
});

describe("changement de mot de passe", () => {
  it("modifie le mot de passe depuis le profil", async () => {
    vi.mocked(changePassword).mockResolvedValue();
    const user = userEvent.setup();
    mount("/profil", true);

    await user.type(screen.getByLabelText("Mot de passe actuel"), "password123");
    await user.type(screen.getByLabelText("Nouveau mot de passe"), "nouveauPass123");
    await user.type(screen.getByLabelText("Confirmer le nouveau mot de passe"), "nouveauPass123");
    await user.click(screen.getByRole("button", { name: "Changer le mot de passe" }));

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith(
      expect.any(String),
      "password123",
      "nouveauPass123",
    ));
    expect(await screen.findByText("Mot de passe modifié avec succès.")).toBeInTheDocument();
  }, 10_000);

  it("refuse si les mots de passe ne correspondent pas", async () => {
    const user = userEvent.setup();
    mount("/profil", true);

    await user.type(screen.getByLabelText("Mot de passe actuel"), "password123");
    await user.type(screen.getByLabelText("Nouveau mot de passe"), "nouveauPass123");
    await user.type(screen.getByLabelText("Confirmer le nouveau mot de passe"), "autreChose123");
    await user.click(screen.getByRole("button", { name: "Changer le mot de passe" }));

    expect(screen.getByText("Les mots de passe ne correspondent pas.")).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it("affiche l'erreur du serveur si le mot de passe actuel est faux", async () => {
    vi.mocked(changePassword).mockRejectedValue(new ApiError(400, "Mot de passe actuel incorrect."));
    const user = userEvent.setup();
    mount("/profil", true);

    await user.type(screen.getByLabelText("Mot de passe actuel"), "mauvais");
    await user.type(screen.getByLabelText("Nouveau mot de passe"), "nouveauPass123");
    await user.type(screen.getByLabelText("Confirmer le nouveau mot de passe"), "nouveauPass123");
    await user.click(screen.getByRole("button", { name: "Changer le mot de passe" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Mot de passe actuel incorrect.");
  });
});

describe("mot de passe oublié", () => {
  it("affiche le lien depuis la connexion", () => {
    mount("/login");
    expect(screen.getByRole("link", { name: "Mot de passe oublié ?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("demande un lien puis réinitialise le mot de passe", async () => {
    vi.mocked(forgotPassword).mockResolvedValue({
      message: "Si un compte existe pour cette adresse, un lien de réinitialisation a été généré.",
      resetToken: "tok-123",
    });
    vi.mocked(resetPassword).mockResolvedValue();
    const user = userEvent.setup();
    mount("/forgot-password");

    await user.type(screen.getByLabelText("Adresse courriel"), "yassine@smartcampus.ma");
    await user.click(screen.getByRole("button", { name: "Envoyer le lien" }));

    await waitFor(() => expect(forgotPassword).toHaveBeenCalledWith("yassine@smartcampus.ma"));
    const link = await screen.findByRole("link", { name: "Réinitialiser mon mot de passe" });
    expect(link).toHaveAttribute("href", "/reset-password?token=tok-123");

    await user.click(link);
    await user.type(screen.getByLabelText("Nouveau mot de passe"), "secret1234");
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "secret1234");
    await user.click(screen.getByRole("button", { name: "Réinitialiser le mot de passe" }));

    await waitFor(() => expect(resetPassword).toHaveBeenCalledWith("tok-123", "secret1234"));
    expect(await screen.findByText(/Mot de passe réinitialisé avec succès/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Se connecter" })).toBeInTheDocument();
  });

  it("affiche l'erreur si le jeton est expiré", async () => {
    vi.mocked(resetPassword).mockRejectedValue(
      new ApiError(400, "Lien de réinitialisation invalide ou expiré."),
    );
    const user = userEvent.setup();
    mount("/reset-password?token=expire");

    await user.type(screen.getByLabelText("Nouveau mot de passe"), "secret1234");
    await user.type(screen.getByLabelText("Confirmer le mot de passe"), "secret1234");
    await user.click(screen.getByRole("button", { name: "Réinitialiser le mot de passe" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lien de réinitialisation invalide ou expiré.",
    );
  });
});
