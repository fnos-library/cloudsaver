<template>
  <div class="login-shell">
    <div class="login-card">
      <div class="login-brand">
        <div class="brand-mark">CS</div>
        <div>
          <h1>CloudSaver</h1>
          <p>飞牛 NAS 百度网盘影视中心</p>
        </div>
      </div>

      <form class="login-form" @submit.prevent="handleSubmit">
        <div class="field">
          <label>用户名</label>
          <input v-model="form.username" type="text" placeholder="请输入用户名" required />
        </div>

        <div class="field">
          <label>密码</label>
          <input v-model="form.password" type="password" placeholder="请输入密码" required />
        </div>

        <div v-if="isRegister" class="field">
          <label>注册码</label>
          <input v-model="form.registerCode" type="text" placeholder="请输入管理员/用户注册码" required />
        </div>

        <button type="submit" class="btn-submit" :disabled="loading">
          {{ loading ? "请稍候..." : isRegister ? "注册账号" : "立即登录" }}
        </button>
      </form>

      <div class="login-switch">
        <button type="button" class="link-btn" @click="isRegister = !isRegister">
          {{ isRegister ? "已有账号？去登录" : "首次使用？注册新账号" }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { userApi } from "@/api/user";
import { STORAGE_KEYS } from "@/constants/storage";

const router = useRouter();
const isRegister = ref(false);
const loading = ref(false);
const form = reactive({
  username: "",
  password: "",
  registerCode: "",
});

const handleSubmit = async () => {
  loading.value = true;
  try {
    if (isRegister.value) {
      await userApi.register({
        username: form.username.trim(),
        password: form.password,
        registerCode: form.registerCode.trim(),
      });
      ElMessage.success("注册成功，请登录");
      isRegister.value = false;
    } else {
      const res: any = await userApi.login({
        username: form.username.trim(),
        password: form.password,
      });
      const token = res?.data?.token || res?.token;
      if (token) {
        localStorage.setItem(STORAGE_KEYS.TOKEN, token);
        ElMessage.success("登录成功");
        router.push("/douban");
      } else {
        ElMessage.error(res?.message || "登录失败");
      }
    }
  } catch {
    // error shown by interceptor
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped lang="scss">
.login-shell {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background:
    radial-gradient(circle at 20% 15%, rgba(229, 9, 20, 0.22), transparent 45%),
    radial-gradient(circle at 80% 85%, rgba(99, 102, 241, 0.22), transparent 45%),
    #0b0f19;
}

.login-card {
  width: 100%;
  max-width: 400px;
  padding: 34px 30px;
  border-radius: 20px;
  background: rgba(19, 28, 46, 0.88);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
}

.login-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 26px;

  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
    color: #fff;
  }
  p {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--cs-text-secondary);
  }
}

.brand-mark {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: linear-gradient(135deg, #e50914 0%, #b91c1c 60%, #6366f1 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 18px;
  color: #fff;
  box-shadow: 0 8px 24px rgba(229, 9, 20, 0.4);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: 12px;
    font-weight: 600;
    color: #cbd5e1;
  }

  input {
    height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(11, 15, 25, 0.72);
    color: #fff;
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s;

    &:focus {
      border-color: var(--cs-indigo);
    }
  }
}

.btn-submit {
  margin-top: 6px;
  height: 44px;
  border: none;
  border-radius: 10px;
  background: var(--cs-red);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 22px rgba(229, 9, 20, 0.4);
  transition: background 0.18s;

  &:hover:not(:disabled) {
    background: var(--cs-red-hover);
  }
  &:disabled {
    opacity: 0.6;
  }
}

.login-switch {
  margin-top: 18px;
  text-align: center;
}

.link-btn {
  border: none;
  background: transparent;
  color: #94a3b8;
  font-size: 13px;
  cursor: pointer;

  &:hover {
    color: #fff;
  }
}
</style>
