import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { apiError } from '../api/client';
import { registerUser } from '../api/endpoints';
import { AuthCard } from '../components/AuthCard';
import { Alert, Button, Field, Input } from '../components/ui';

export function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const mutation = useMutation({
    mutationFn: () => registerUser(form),
    onSuccess: () => navigate('/login', { state: { registered: true } }),
  });
  // editing a field clears the old server errors
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm({ ...form, [key]: e.target.value });
    if (mutation.isError) mutation.reset();
  };

  const err = mutation.isError ? apiError(mutation.error) : null;
  const fieldError = (k: keyof typeof form) => err?.errors?.[k]?.[0];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <AuthCard title="Create your account" subtitle={<>Already have one? <Link to="/login" className="font-medium text-brand-600 hover:underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" error={fieldError('name')}>
          <Input autoComplete="name" value={form.name} onChange={set('name')} invalid={!!fieldError('name')} />
        </Field>
        <Field label="Email" error={fieldError('email')}>
          <Input type="email" autoComplete="email" value={form.email} onChange={set('email')} invalid={!!fieldError('email')} />
        </Field>
        <Field label="Password" error={fieldError('password') ?? (!err ? 'At least 8 characters, with a letter and a number' : undefined)}>
          <Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} invalid={!!fieldError('password')} />
        </Field>
        <Field label="Confirm password" error={fieldError('confirmPassword')}>
          <Input type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} invalid={!!fieldError('confirmPassword')} />
        </Field>
        {err && !err.errors && <Alert>{err.message}</Alert>}
        <Button type="submit" className="w-full" loading={mutation.isPending}>Create account</Button>
      </form>
    </AuthCard>
  );
}
