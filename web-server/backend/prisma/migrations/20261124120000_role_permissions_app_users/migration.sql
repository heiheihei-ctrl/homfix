-- 角色菜单权限
CREATE TABLE "role_permissions" (
    "role" "Role" NOT NULL,
    "menus" TEXT[] NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role")
);

-- App 用户禁用标记
ALTER TABLE "mobile_accounts" ADD COLUMN "blocked" BOOLEAN NOT NULL DEFAULT false;
