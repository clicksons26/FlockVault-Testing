# FlockVault-Testing

Official FlockVault Development and Pre-Release Testing Environment.

Developed by Click & Sons, LLC.

## Founding Flock Beta Program

- 10 selected beta testers
- 30-day testing period
- Dedicated testing environment
- Fictional test records only

## Deployment Update

November 30, 2026 - Fresh deployment attempt.

Built On Feathers & Family.

### Testing email confirmation

In the **testing** Supabase dashboard, go to **Authentication → URL Configuration**
and add the exact redirect URL below. Keep **Confirm email** enabled in the Email
provider settings and keep the **Confirm signup** email link set to
`{{ .ConfirmationURL }}`.

```text
https://clicksons26.github.io/FlockVault-Testing/?founding-flock=confirm
```

The email link verifies the signup at Supabase and redirects to the GitHub Pages
root. The page removes confirmation parameters and prompts for password sign-in.
This works when testers open the email on another device. A token-hash template
is unnecessary.
