import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  consumeInviteCode,
  normalizeInviteCode,
  translateAuthError,
  validateInviteCode,
} from '../lib/authInvites';
import { btnPrimaryCls, btnSecondaryCls, Field, inputCls, StudioMark } from './ui';
import { ToastType } from '../types/studio';
import heroAtelierImg from '../assets/images/studio_hero_atelier_1798739798539.jpg';

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

interface AuthViewProps {
  onToast: (message: string, type?: ToastType) => void;
  recoveryMode?: boolean;
  onRecoveryDone?: () => void;
  onCancelRecovery?: () => Promise<void>;
}

export function AuthView({
  onToast,
  recoveryMode = false,
  onRecoveryDone,
  onCancelRecovery,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'reset' : 'login');
  const [email, setEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (recoveryMode) {
      setMode('reset');
      setError('');
      setSuccessMsg('');
      setPassword('');
      setConfirmPassword('');
    }
  }, [recoveryMode]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError('');
    setSuccessMsg('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'forgot') {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Informe um e-mail válido.');
        return;
      }

      setLoading(true);
      try {
        const redirectTo = window.location.origin;
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo,
        });
        if (resetErr) throw resetErr;

        setSuccessMsg(
          'Se este e-mail estiver cadastrado, enviaremos um link para redefinir sua senha em instantes. Verifique também a caixa de spam.',
        );
      } catch (err) {
        setError(translateAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (password.length < 6) {
        setError('A nova senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas não coincidem.');
        return;
      }

      setLoading(true);
      try {
        const { error: updateErr } = await supabase.auth.updateUser({ password });
        if (updateErr) throw updateErr;

        setPassword('');
        setConfirmPassword('');
        onToast('Senha atualizada com sucesso.', 'success');
        onRecoveryDone?.();
      } catch (err) {
        setError(translateAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!cleanEmail || !password) {
      setError('Preencha e-mail e senha.');
      return;
    }

    if (mode === 'signup') {
      const cleanCode = normalizeInviteCode(inviteCode);
      if (!cleanCode) {
        setError('Informe o código de autorização fornecido pelo administrador do estúdio.');
        return;
      }
      if (password.length < 6) {
        setError('A senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas não coincidem.');
        return;
      }

      setLoading(true);
      try {
        const status = await validateInviteCode(cleanCode, cleanEmail);

        if (status === 'not_configured') {
          setError(
            'A criação de contas exige autorização do administrador. Peça para enviarem um convite direto pelo painel do Supabase ou ativarem os códigos de autorização.',
          );
          return;
        }
        if (status === 'error') {
          setError('Não foi possível validar o código de autorização agora. Tente novamente.');
          return;
        }
        if (status !== 'valid') {
          setError(
            'Código de autorização inválido, expirado, já utilizado ou não liberado para este e-mail.',
          );
          return;
        }

        const { data, error: authErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { invite_code: cleanCode },
          },
        });
        if (authErr) throw authErr;

        await consumeInviteCode(cleanCode, cleanEmail);

        setInviteCode('');
        setPassword('');
        setConfirmPassword('');

        if (data.user && !data.session) {
          setSuccessMsg(
            'Conta criada com autorização. Verifique seu e-mail para confirmar o acesso.',
          );
          onToast('Conta autorizada criada. Confirme seu e-mail para entrar.', 'success');
          setMode('login');
        } else {
          onToast('Conta criada com autorização.', 'success');
        }
      } catch (err) {
        setError(translateAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Login
    setLoading(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (authErr) throw authErr;
    } catch (err) {
      setError(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  const heading =
    mode === 'login'
      ? 'Entrar no painel'
      : mode === 'signup'
        ? 'Criar conta autorizada'
        : mode === 'forgot'
          ? 'Recuperar senha'
          : 'Definir nova senha';

  const subtitle =
    mode === 'login'
      ? 'Acesse com seu e-mail e senha do estúdio.'
      : mode === 'signup'
        ? 'Novos cadastros exigem um código de autorização emitido pelo administrador.'
        : mode === 'forgot'
          ? 'Informe o e-mail da sua conta para receber o link de redefinição.'
          : 'Escolha uma nova senha segura para acessar o painel.';

  return (
    <div className="grid min-h-screen grid-cols-1 bg-canvas lg:grid-cols-12">
      {/* Lado visual editorial */}
      <div className="relative hidden overflow-hidden border-r border-line lg:col-span-6 lg:block xl:col-span-7">
        {imgFailed ? (
          <div className="h-full w-full bg-gradient-to-br from-zinc-900 via-[#12100C] to-black" />
        ) : (
          <img
            src={heroAtelierImg}
            alt="Interior minimalista do estúdio de tatuagem DARK013TATTOO com iluminação quente"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070708]/95 via-[#070708]/35 to-[#070708]/25" />
        <div className="absolute inset-x-0 bottom-0 p-10 xl:p-14">
          <p className="font-mono text-xs tracking-wider text-brass">
            Tatuagens e Body Piercings · Estúdio · {new Date().getFullYear()}
          </p>
          <h2 className="mt-3 max-w-lg font-display text-4xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance]">
            Precisão artística no estúdio. Controle absoluto no caixa.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-300">
            Agenda, serviços com duplo pagamento, repasses, estoque de joias e materiais, relatórios financeiros e comprovantes em PDF em um só ambiente.
          </p>
        </div>
      </div>

      {/* Formulário de acesso */}
      <div className="flex flex-col justify-between px-6 py-10 sm:px-12 lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <StudioMark className="h-5 w-5 text-brass" />
            <span className="font-display text-base font-extrabold tracking-[0.06em] text-white whitespace-nowrap">
              DARK013TATTOO
            </span>
          </div>
          <span className="text-xs text-zinc-500 whitespace-nowrap">Acesso restrito</span>
        </div>

        <div className="mx-auto my-12 w-full max-w-sm">
          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={async () => {
                if (mode === 'reset' && onCancelRecovery) {
                  await onCancelRecovery();
                }
                switchMode('login');
              }}
              className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao login
            </button>
          )}

          <h1 className="font-display text-3xl font-bold tracking-tight text-white">{heading}</h1>
          <p className="mt-2 text-sm text-zinc-400">{subtitle}</p>

          {(mode === 'login' || mode === 'signup') && (
            <div
              className="mt-7 grid grid-cols-2 rounded-lg border border-line bg-surface p-1"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login' ? 'bg-brass text-[#0B0A08]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'signup' ? 'bg-brass text-[#0B0A08]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Com autorização
              </button>
            </div>
          )}

          {mode === 'signup' && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-3 text-xs text-zinc-300">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
              <p className="leading-relaxed">
                O cadastro aberto está desativado. Solicite um código de autorização ao responsável pelo estúdio antes de continuar.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode !== 'reset' && (
              <Field label="E-mail" htmlFor="auth-email">
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className={inputCls}
                />
              </Field>
            )}

            {mode === 'signup' && (
              <Field
                label="Código de autorização"
                htmlFor="auth-invite-code"
                hint="Fornecido pelo administrador do estúdio."
              >
                <input
                  id="auth-invite-code"
                  type="text"
                  autoComplete="one-time-code"
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  required
                  className={`${inputCls} font-mono tracking-wider`}
                />
              </Field>
            )}

            {mode !== 'forgot' && (
              <Field
                label={mode === 'reset' ? 'Nova senha' : 'Senha'}
                htmlFor="auth-password"
                hint={mode === 'signup' || mode === 'reset' ? 'Mínimo de 6 caracteres.' : undefined}
              >
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={mode === 'signup' || mode === 'reset' ? 6 : undefined}
                    required
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-zinc-500 transition-colors hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
            )}

            {mode === 'login' && (
              <div className="-mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-medium text-zinc-400 transition-colors hover:text-white"
                >
                  Esqueci minha senha
                </button>
              </div>
            )}

            {(mode === 'signup' || mode === 'reset') && (
              <Field
                label={mode === 'reset' ? 'Confirmar nova senha' : 'Confirmar senha'}
                htmlFor="auth-password-confirm"
              >
                <input
                  id="auth-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repita a senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={6}
                  required
                  className={inputCls}
                />
              </Field>
            )}

            {error && (
              <p className="rounded-lg border border-red-900/70 bg-red-950/35 px-3 py-2 text-xs leading-relaxed text-red-300">
                {error}
              </p>
            )}

            {successMsg && (
              <p className="rounded-lg border border-emerald-900/70 bg-emerald-950/35 px-3 py-2 text-xs leading-relaxed text-emerald-300">
                {successMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`${btnPrimaryCls} w-full py-2.5`}
            >
              {loading
                ? 'Processando...'
                : mode === 'login'
                  ? 'Entrar'
                  : mode === 'signup'
                    ? 'Validar e criar conta'
                    : mode === 'forgot'
                      ? 'Enviar link de recuperação'
                      : 'Salvar nova senha'}
            </button>

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`${btnSecondaryCls} w-full`}
              >
                Cancelar
              </button>
            )}
          </form>
        </div>

        <p className="text-xs text-zinc-500">
          Autenticação protegida via Supabase · Novos acessos somente autorizados.
        </p>
      </div>
    </div>
  );
}
