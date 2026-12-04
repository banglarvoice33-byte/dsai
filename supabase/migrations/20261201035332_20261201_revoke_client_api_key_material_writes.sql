REVOKE INSERT, UPDATE ON TABLE public.api_keys FROM authenticated;
REVOKE INSERT (encrypted_key, iv, auth_tag, wrapped_dek) ON TABLE public.api_keys FROM authenticated;
REVOKE UPDATE (encrypted_key, iv, auth_tag, wrapped_dek) ON TABLE public.api_keys FROM authenticated;
GRANT UPDATE (status, fingerprint_last4, updated_at) ON TABLE public.api_keys TO authenticated;
