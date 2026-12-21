import { randomUUID } from 'node:crypto';
import type { UserRole } from '@autohex/contracts';

/**
 * In-memory замінник PrismaService для юніт-тестів auth: лише ті виклики `user` і `session`,
 * що роблять AuthService, сід адміністратора і /__test__/customer-session. Тести не залежать від БД,
 * а `users`/`sessions` можна перевірити напряму («що лежить у БД», AC-M4-07).
 */
export type FakeUser = {
  id: string;
  email: string;
  passwordHash: string | null;
  name: string;
  role: UserRole;
  createdAt: Date;
};
export type FakeSession = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
};

type UserWhere = { id?: string; email?: string };
type SessionWhere = {
  id?: string;
  tokenHash?: string;
  userId?: string;
  expiresAt?: { lte: Date };
};

export class FakePrisma {
  readonly users = new Map<string, FakeUser>();
  readonly sessions = new Map<string, FakeSession>();

  private findUser(where: UserWhere): FakeUser | null {
    for (const u of this.users.values()) {
      if (where.id !== undefined && u.id !== where.id) continue;
      if (where.email !== undefined && u.email !== where.email) continue;
      return u;
    }
    return null;
  }

  private matches(s: FakeSession, where: SessionWhere): boolean {
    if (where.id !== undefined && s.id !== where.id) return false;
    if (where.tokenHash !== undefined && s.tokenHash !== where.tokenHash) return false;
    if (where.userId !== undefined && s.userId !== where.userId) return false;
    if (where.expiresAt && s.expiresAt.getTime() > where.expiresAt.lte.getTime()) return false;
    return true;
  }

  readonly user = {
    findUnique: async ({ where }: { where: UserWhere }) => this.findUser(where),
    create: async ({ data }: { data: Partial<FakeUser> & { email: string; name: string } }) => {
      if (this.findUser({ email: data.email })) throw new Error('Unique constraint: email');
      const user: FakeUser = {
        id: randomUUID(),
        passwordHash: null,
        role: 'CUSTOMER',
        createdAt: new Date(),
        ...data,
      };
      this.users.set(user.id, user);
      return user;
    },
    update: async ({ where, data }: { where: UserWhere; data: Partial<FakeUser> }) => {
      const user = this.findUser(where);
      if (!user) throw new Error('Record not found');
      Object.assign(user, data);
      return user;
    },
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: UserWhere;
      create: Partial<FakeUser> & { email: string; name: string };
      update: Partial<FakeUser>;
    }) => {
      const user = this.findUser(where);
      if (user) return this.user.update({ where, data: update });
      return this.user.create({ data: create });
    },
  };

  readonly session = {
    create: async ({ data }: { data: Omit<FakeSession, 'id' | 'createdAt'> }) => {
      const session: FakeSession = { id: randomUUID(), createdAt: new Date(), ...data };
      this.sessions.set(session.id, session);
      return session;
    },
    findUnique: async ({ where }: { where: SessionWhere; include?: { user: true } }) => {
      const s = [...this.sessions.values()].find((x) => this.matches(x, where));
      if (!s) return null;
      const user = this.users.get(s.userId);
      if (!user) throw new Error('Session без користувача');
      return { ...s, user };
    },
    update: async ({ where, data }: { where: SessionWhere; data: Partial<FakeSession> }) => {
      const s = [...this.sessions.values()].find((x) => this.matches(x, where));
      if (!s) throw new Error('Record not found');
      Object.assign(s, data);
      return s;
    },
    deleteMany: async ({ where }: { where: SessionWhere }) => {
      let count = 0;
      for (const [id, s] of this.sessions) {
        if (this.matches(s, where)) {
          this.sessions.delete(id);
          count++;
        }
      }
      return { count };
    },
  };

  /** Для POST /__test__/reset: «тестова база» без таблиць, тож скидання = очищення пам’яті + сід. */
  async $queryRaw(strings: TemplateStringsArray): Promise<unknown[]> {
    if (strings.join('').includes('current_database')) return [{ name: 'autohex_fake_test' }];
    this.users.clear();
    this.sessions.clear();
    return [];
  }

  async $executeRawUnsafe(): Promise<number> {
    return 0;
  }

  async $disconnect(): Promise<void> {}
}
