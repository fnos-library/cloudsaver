<template>
  <div class="nf-login">
    <div class="nf-login-nav">
      <span class="wordmark">CLOUDSAVER</span>
    </div>

    <div class="login-box">
      <h1>{{ isRegister ? "注册账号" : "登录" }}</h1>

      <form class="login-form" @submit.prevent="handleSubmit">
        <input v-model="form.username" type="text" placeholder="用户名" required />
        <input v-model="form.password" type="password" placeholder="密码" required />
        <input
          v-if="isRegister"
          v-model="form.registerCode"
          type="text"
          placeholder="注册码"
          required
        />

        <button type="submit" class="btn-login" :disabled="loading">
          {{ loading ? "请稍候..." : isRegister ? "注册" : "登录" }}
        </button>
      </form>

      <div class="login-foot">
        <button type="button" class="switch-btn" @click="isRegister = !isRegister">
          {{ isRegister ? "已有账号？立即登录" : "首次使用？注册新账号" }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from "vue";
import { useRouter, useRoute } from "vue-router";
import { ElMessage } from "element-plus";
import { userApi } from "@/api/user";
import { STORAGE_KEYS } from "@/constants/storage";

const router = useRouter();
const route = useRoute();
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
        const rawRedirect = typeof route.query.redirect === "string" ? route.query.redirect : "";
        const target =
          rawRedirect && rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
            ? rawRedirect
            : "/douban";
        router.replace(target);
      } else {
        ElMessage.error(res?.message || "登录失败");
      }
    }
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped lang="scss">
.nf-login {
  min-height: 100vh;
  background:
    radial-gradient(ellipse at top, rgba(229, 9, 20, 0.16), transparent 55%),
    #0b0b0b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.nf-login-nav {
  position: fixed;
  top: 24px;
  left: 4%;
}

.wordmark {
  color: var(--nf-red);
  font-size: 26px;
  font-weight: 900;
  letter-spacing: 2px;
}

.login-box {
  width: 100%;
  max-width: 410px;
  padding: 48px 42px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.1);

  h1 {
    margin: 0 0 26px;
    font-size: 30px;
    font-weight: 700;
    color: #fff;
  }
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 14px;

  input {
    height: 48px;
    padding: 0 16px;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: #161616;
    color: #fff;
    font-size: 14px;
    outline: none;

    &:focus {
      border-color: #fff;
    }
  }
}

.btn-login {
  margin-top: 10px;
  height: 46px;
  border: none;
  border-radius: 4px;
  background: var(--nf-red);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--nf-red-hover);
  }
}

.login-foot {
  margin-top: 22px;
  text-align: center;
}

.switch-btn {
  border: none;
  background: transparent;
  color: #a3a3a3;
  font-size: 13px;
  cursor: pointer;

  &:hover {
    color: #fff;
  }
}
</style>
