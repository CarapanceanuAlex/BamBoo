import { useState } from "react";
import { Text, View } from "react-native";

import { isValidEmail } from "../../account";
import { userMessage } from "../../api";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { FieldError } from "../../components/FieldError";
import {
  BIO_MAX_LENGTH,
  NAME_MAX_LENGTH,
  bioProblem,
  nameProblem,
} from "../../components/ProfileFields";
import { SettingsScreen } from "../../components/SettingsScreen";
import { TextField } from "../../components/TextField";
import { useSession } from "../../state/session";

type Errors = Partial<Record<"email" | "name" | "bio" | "form", string>>;

function PasswordCard() {
  const { login, requestPasswordReset } = useSession();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await requestPasswordReset();
      setNotice(
        login?.kind === "demo"
          ? "Demo account: nothing was sent."
          : "Check your email for a link to set a new password.",
      );
    } catch (e) {
      setError(userMessage(e, "Could not send the email."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="gap-3 rounded-[7px] p-[17px]">
      <Text className="text-label font-bold text-ink">Password</Text>
      {login?.kind === "social" ? (
        <Text className="text-caption text-muted">
          You sign in with {login.provider}; change your password there.
        </Text>
      ) : (
        <>
          <Text className="text-caption text-muted">
            We email you a link to choose a new password.
          </Text>
          {login?.kind === "demo" ? (
            <Text className="text-caption text-muted">
              Demo account: no email is sent.
            </Text>
          ) : null}
          <Button
            variant="secondary"
            icon="lock-reset"
            label="Change password"
            loading={busy}
            onPress={() => void send()}
            className="min-h-[44px] flex-row items-center justify-center gap-2 py-2"
          />
          {notice ? (
            <Text
              accessibilityRole="alert"
              className="text-caption font-bold text-ink"
            >
              {notice}
            </Text>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
        </>
      )}
    </Card>
  );
}

export default function AccountDetailsScreen() {
  const { user, saveProfile, updateEmail } = useSession();
  const profile = user?.profile;
  const savedEmail = user?.email ?? "";
  const [email, setEmail] = useState(savedEmail);
  const [name, setName] = useState(profile?.name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const emailChanged = email.trim() !== savedEmail;
  const profileChanged =
    name.trim() !== (profile?.name ?? "") ||
    bio.trim() !== (profile?.bio ?? "");
  const changed = emailChanged || profileChanged;

  const edit = (set: (text: string) => void) => (text: string) => {
    set(text);
    setSaved(false);
  };

  const save = async () => {
    const next: Errors = {
      email:
        emailChanged && !isValidEmail(email.trim())
          ? "Enter a valid email."
          : undefined,
      name: profileChanged ? nameProblem(name) : undefined,
      bio: profileChanged ? bioProblem(bio) : undefined,
    };
    setErrors(next);
    setSaved(false);
    if (next.email || next.name || next.bio) return;

    setSaving(true);
    const failed: Errors = {};
    // Each part saves on its own, so one failing does not lose the other.
    if (emailChanged) {
      try {
        await updateEmail(email.trim());
      } catch (e) {
        failed.email = userMessage(e, "Could not change your email.");
      }
    }
    if (profileChanged && profile) {
      try {
        await saveProfile({ ...profile, name: name.trim(), bio: bio.trim() });
      } catch (e) {
        failed.form = userMessage(e, "Could not save your details.");
      }
    }
    setErrors(failed);
    setSaved(Object.keys(failed).length === 0);
    setSaving(false);
  };

  return (
    <SettingsScreen title="Account details">
      <Card className="gap-4 rounded-[7px] p-[17px]">
        <TextField
          label="Email"
          value={email}
          onChangeText={edit(setEmail)}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          error={errors.email}
        />
        <TextField
          label="Name"
          value={name}
          onChangeText={edit(setName)}
          maxLength={NAME_MAX_LENGTH}
          error={errors.name}
        />
        <TextField
          label="About me"
          value={bio}
          onChangeText={edit(setBio)}
          maxLength={BIO_MAX_LENGTH}
          multiline
          error={errors.bio}
        />
        {errors.form ? <FieldError>{errors.form}</FieldError> : null}
        {saved ? (
          <Text
            accessibilityRole="alert"
            className="text-caption font-bold text-ink"
          >
            Saved.
          </Text>
        ) : null}
        <View>
          <Button
            label="Save"
            disabled={!changed}
            loading={saving}
            onPress={() => void save()}
          />
        </View>
      </Card>
      <PasswordCard />
    </SettingsScreen>
  );
}
