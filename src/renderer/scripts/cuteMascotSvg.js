/**
 * 100% 原创现代科技萌 2.5D 吉祥物（极光小海豹「啵啵」 & 浮云小肥猫「糯糯」）
 * - 零粗黑/粗棕描边，采用无硬边流线大轮廓 + 多层丝滑体积渐变 + 空气感月牙高光
 * - 所有互动道具（悬浮冰晶探测镜、云朵收纳盒、极光星芒等）置于最顶层前景，彻底杜绝穿模遮挡
 * - 60fps 二阶弹簧物理引擎（极光水珠 / 猫耳 / 尾鳍 / 卷尾惯性摆动 + 自然随机眨眼 + 挤压拉伸）
 * - 主窗口与透明悬浮桌宠共用同一渲染内核
 */

let uidSeed = 1;

export function buildMascotMarkup(uid) {
  return `
<svg class="cute-rig-svg" viewBox="0 0 260 260" xmlns="http://www.w3.org/2000/svg" aria-label="原创现代 2.5D 萌宠搭档">
  <defs>
    <!-- 柔和悬浮影滤镜（专供前景水晶镜与漂浮水珠，极轻盈不脏画） -->
    <filter id="softGlow-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#2B67C9" flood-opacity="0.18"/>
    </filter>
    <filter id="warmGlow-${uid}" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#C77B58" flood-opacity="0.16"/>
    </filter>

    <!-- ============ 角色 1：极光小海豹「啵啵」（冰川晴空蓝 × 奶油雪白 2.5D） ============ -->
    <radialGradient id="sealBody-${uid}" cx="36%" cy="24%" r="76%">
      <stop offset="0%" stop-color="#89CAFF"/>
      <stop offset="46%" stop-color="#569EFF"/>
      <stop offset="86%" stop-color="#357AEF"/>
      <stop offset="100%" stop-color="#2763D4"/>
    </radialGradient>
    <linearGradient id="sealFin-${uid}" x1="15%" y1="0%" x2="85%" y2="100%">
      <stop offset="0%" stop-color="#76BCFF"/>
      <stop offset="100%" stop-color="#2E72E6"/>
    </linearGradient>
    <radialGradient id="sealBelly-${uid}" cx="48%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="68%" stop-color="#F1F7FF"/>
      <stop offset="100%" stop-color="#D7E9FF"/>
    </radialGradient>
    <radialGradient id="sealDrop-${uid}" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#E8FFFB"/>
      <stop offset="48%" stop-color="#6FE3E8"/>
      <stop offset="100%" stop-color="#3A98F7"/>
    </radialGradient>
    <linearGradient id="sealTopGloss-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.56"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sealEye-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#14294D"/>
      <stop offset="60%" stop-color="#214680"/>
      <stop offset="100%" stop-color="#3A72C4"/>
    </linearGradient>

    <!-- ============ 角色 2：浮云小肥猫「糯糯」（暖玉奶油云 × 柔蜜桃 2.5D） ============ -->
    <radialGradient id="catBody-${uid}" cx="38%" cy="22%" r="76%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="52%" stop-color="#FFF5EB"/>
      <stop offset="84%" stop-color="#F2DCC9"/>
      <stop offset="100%" stop-color="#E4C3AA"/>
    </radialGradient>
    <linearGradient id="catPeach-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFC2A6"/>
      <stop offset="60%" stop-color="#F69E7F"/>
      <stop offset="100%" stop-color="#E58064"/>
    </linearGradient>
    <linearGradient id="catEarIn-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFE0D7"/>
      <stop offset="100%" stop-color="#FFB9AF"/>
    </linearGradient>
    <linearGradient id="catEye-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#2E1D17"/>
      <stop offset="62%" stop-color="#553629"/>
      <stop offset="100%" stop-color="#8C5941"/>
    </linearGradient>

    <!-- 柔和雾面腮红 -->
    <radialGradient id="blushSeal-${uid}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FF9EB5" stop-opacity="0.62"/>
      <stop offset="65%" stop-color="#FFAEC2" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#FFAEC2" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="blushStrong-${uid}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FF7F9E" stop-opacity="0.82"/>
      <stop offset="65%" stop-color="#FF9CB4" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#FF9CB4" stop-opacity="0"/>
    </radialGradient>

    <!-- ============ 前景现代玻璃拟态道具渐变（零粗黑边） ============ -->
    <linearGradient id="crystalRim-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="45%" stop-color="#A5D8FF"/>
      <stop offset="100%" stop-color="#4A90F5"/>
    </linearGradient>
    <radialGradient id="crystalGlass-${uid}" cx="32%" cy="28%" r="72%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.82"/>
      <stop offset="48%" stop-color="#BAE8FF" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#60B8FF" stop-opacity="0.26"/>
    </radialGradient>
    <linearGradient id="crystalHandle-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7CC2FF"/>
      <stop offset="100%" stop-color="#3777E8"/>
    </linearGradient>
    <linearGradient id="softBoxFront-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F7D5AE"/>
      <stop offset="100%" stop-color="#E4B17C"/>
    </linearGradient>
    <linearGradient id="softBroomStick-${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F2F7FF"/>
      <stop offset="100%" stop-color="#C8DCFA"/>
    </linearGradient>
    <linearGradient id="softBroomBristle-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#9BEFD2"/>
      <stop offset="100%" stop-color="#4CC29B"/>
    </linearGradient>
    <linearGradient id="sparkleGold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF2A6"/>
      <stop offset="100%" stop-color="#FFC64D"/>
    </linearGradient>
    <linearGradient id="sparkleCyan-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B8F7FF"/>
      <stop offset="100%" stop-color="#58B7FF"/>
    </linearGradient>
  </defs>

  <!-- 柔和环境地面投影 -->
  <ellipse class="rig-shadow" cx="130" cy="232" rx="54" ry="10" fill="#2A518A" opacity="0.12"/>

  <!-- 整体身体根骨骼（围绕脚底 130, 228 做呼吸/跳跃/挤压拉伸） -->
  <g class="rig-root">
    <!-- ==================== 1. 尾部图层（独立二阶弹簧摇摆） ==================== -->
    <g class="rig-tail">
      <!-- 极光小海豹「啵啵」：流畅双瓣柔和冰蓝尾鳍 -->
      <g class="only-seal">
        <path d="M168 188 C192 184, 212 164, 214 148 C215 139, 204 139, 196 150 C190 158, 185 162, 182 164 C194 166, 212 172, 216 184 C219 194, 204 202, 188 201 C176 200, 168 197, 164 195 Z"
              fill="url(#sealFin-${uid})"/>
        <path d="M180 183 C194 176, 204 164, 207 154 C201 160, 192 170, 178 176 Z"
              fill="#FFFFFF" opacity="0.28"/>
      </g>
      <!-- 浮云小肥猫「糯糯」：圆润蜜桃尾尖大卷尾 -->
      <g class="only-cat">
        <path d="M166 196 C198 194, 216 168, 209 140 C205 124, 188 124, 186 140 C184 152, 194 158, 190 170 C186 182, 174 186, 162 186 Z"
              fill="url(#catBody-${uid})"/>
        <path d="M209 140 C205 124, 188 124, 186 140 C185 147, 190 152, 192 156 C201 154, 209 149, 209 140 Z"
              fill="url(#catPeach-${uid})"/>
        <path d="M198 134 C203 139, 204 148, 201 154" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.4"/>
      </g>
    </g>

    <!-- ==================== 2. 浮云小肥猫短萌小脚（海豹为一体化流线身无需露脚） ==================== -->
    <g class="rig-foot-l">
      <g class="only-cat">
        <ellipse cx="106" cy="216" rx="15" ry="11" fill="url(#catBody-${uid})"/>
        <ellipse cx="106" cy="219" rx="7" ry="4.5" fill="#FFCBC2" opacity="0.72"/>
      </g>
      <g class="only-seal">
        <ellipse cx="106" cy="216" rx="13" ry="6" fill="#2A6AD6" opacity="0.18"/>
      </g>
    </g>
    <g class="rig-foot-r">
      <g class="only-cat">
        <ellipse cx="154" cy="216" rx="15" ry="11" fill="url(#catBody-${uid})"/>
        <ellipse cx="154" cy="219" rx="7" ry="4.5" fill="#FFCBC2" opacity="0.72"/>
      </g>
      <g class="only-seal">
        <ellipse cx="154" cy="216" rx="13" ry="6" fill="#2A6AD6" opacity="0.18"/>
      </g>
    </g>

    <!-- ==================== 3. 圆润一体化 2.5D 身体轮廓 ==================== -->
    <g class="rig-body">
      <!-- 极光小海豹「啵啵」：水滴流线饱满身躯 + 雪白柔光肚皮 -->
      <g class="only-seal" filter="url(#softGlow-${uid})">
        <path d="M130 56 C167 56, 191 84, 192 132 C194 184, 178 218, 130 220 C82 218, 66 184, 68 132 C69 84, 93 56, 130 56 Z"
              fill="url(#sealBody-${uid})"/>
        <!-- 奶油雪白肚皮（自然融合无硬边） -->
        <path d="M130 132 C158 132, 174 156, 173 185 C172 208, 155 218, 130 218 C105 218, 88 208, 87 185 C86 156, 102 132, 130 132 Z"
              fill="url(#sealBelly-${uid})"/>
        <!-- 额顶月牙果冻柔光 -->
        <path d="M96 76 C108 64, 136 62, 154 72 C140 70, 114 72, 98 84 Z"
              fill="url(#sealTopGloss-${uid})"/>
        <!-- 侧身柔和反光边 -->
        <path d="M77 128 C75 154, 79 180, 90 194" fill="none" stroke="#BCE0FF" stroke-width="4" stroke-linecap="round" opacity="0.34"/>
      </g>

      <!-- 浮云小肥猫「糯糯」：蓬松奶油云朵身躯 -->
      <g class="only-cat" filter="url(#warmGlow-${uid})">
        <path d="M130 62 C168 62, 193 88, 194 136 C195 184, 178 218, 130 220 C82 218, 65 184, 66 136 C67 88, 92 62, 130 62 Z"
              fill="url(#catBody-${uid})" stroke="#E3C1AA" stroke-width="1.4" stroke-opacity="0.72"/>
        <!-- 胸口浅蜜桃柔绒心形云纹 -->
        <ellipse cx="130" cy="176" rx="34" ry="28" fill="#FFFFFF" opacity="0.76"/>
        <!-- 额顶柔和光泽 -->
        <path d="M98 78 C110 68, 138 66, 156 76 C140 74, 114 76, 100 86 Z"
              fill="#FFFFFF" opacity="0.75"/>
      </g>
    </g>

    <!-- ==================== 4. 头部动态组（双耳/极光水珠 + 灵动面部表情） ==================== -->
    <g class="rig-head">
      <!-- 左侧弹簧件：海豹头顶极光主水珠 / 肥猫左圆三角耳 -->
      <g class="rig-ear-l">
        <g class="only-seal" filter="url(#softGlow-${uid})">
          <!-- 标志性悬浮极光水珠（无硬边果冻通透感） -->
          <path d="M130 16 C135 28, 144 35, 144 43 C144 51, 138 56, 130 56 C122 56, 116 51, 116 43 C116 35, 125 28, 130 16 Z"
                fill="url(#sealDrop-${uid})"/>
          <ellipse cx="126" cy="39" rx="3.4" ry="5.6" transform="rotate(-14 126 39)" fill="#FFFFFF" opacity="0.82"/>
        </g>
        <g class="only-cat">
          <path d="M74 96 C66 64, 78 44, 100 54 C112 60, 116 74, 110 84 Z"
                fill="url(#catBody-${uid})"/>
          <path d="M74 72 C76 54, 88 49, 100 54 C94 60, 86 67, 74 72 Z"
                fill="url(#catPeach-${uid})"/>
          <path d="M82 86 C78 72, 84 62, 95 66 C102 69, 104 77, 100 84 Z"
                fill="url(#catEarIn-${uid})"/>
        </g>
      </g>

      <!-- 右侧弹簧件：海豹迷你伴生极光小泡 / 肥猫右圆三角耳 -->
      <g class="rig-ear-r">
        <g class="only-seal">
          <circle cx="155" cy="40" r="6" fill="url(#sealDrop-${uid})" opacity="0.88"/>
          <circle cx="153" cy="38" r="2" fill="#FFFFFF" opacity="0.85"/>
          <circle cx="105" cy="44" r="4" fill="#A6ECFF" opacity="0.78"/>
        </g>
        <g class="only-cat">
          <path d="M186 96 C194 64, 182 44, 160 54 C148 60, 144 74, 150 84 Z"
                fill="url(#catBody-${uid})"/>
          <path d="M186 72 C184 54, 172 49, 160 54 C166 60, 174 67, 186 72 Z"
                fill="url(#catPeach-${uid})"/>
          <path d="M178 86 C182 72, 176 62, 165 66 C158 69, 156 77, 160 84 Z"
                fill="url(#catEarIn-${uid})"/>
        </g>
      </g>

      <!-- 浮云小肥猫额头三道极简浅蜜桃云纹 -->
      <g class="only-cat" opacity="0.65">
        <path d="M130 70 L130 82" stroke="#F0A587" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M117 73 L120 83" stroke="#F0A587" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M143 73 L140 83" stroke="#F0A587" stroke-width="4.4" stroke-linecap="round"/>
      </g>

      <!-- 柔雾双腮红 -->
      <ellipse cx="90" cy="128" rx="15" ry="9" fill="url(#blushSeal-${uid})"/>
      <ellipse cx="170" cy="128" rx="15" ry="9" fill="url(#blushSeal-${uid})"/>
      <ellipse class="blush-strong" cx="90" cy="128" rx="18" ry="11" fill="url(#blushStrong-${uid})" opacity="0"/>
      <ellipse class="blush-strong" cx="170" cy="128" rx="18" ry="11" fill="url(#blushStrong-${uid})" opacity="0"/>

      <!-- 极光小海豹专属：圆润纯白小嘴垫 + 极简水润小鼻豆 + 淡雅胡须点 -->
      <g class="only-seal">
        <ellipse cx="122" cy="128" rx="11" ry="8.5" fill="#FFFFFF" opacity="0.96"/>
        <ellipse cx="138" cy="128" rx="11" ry="8.5" fill="#FFFFFF" opacity="0.96"/>
        <ellipse cx="130" cy="121" rx="5.5" ry="3.8" fill="#1E417B"/>
        <ellipse cx="128.5" cy="119.8" rx="1.8" ry="1" fill="#FFFFFF" opacity="0.72"/>
        <!-- 极简科技萌小胡须点 -->
        <circle cx="98" cy="124" r="1.7" fill="#D4EBFF" opacity="0.9"/>
        <circle cx="95" cy="130" r="1.5" fill="#D4EBFF" opacity="0.8"/>
        <circle cx="162" cy="124" r="1.7" fill="#D4EBFF" opacity="0.9"/>
        <circle cx="165" cy="130" r="1.5" fill="#D4EBFF" opacity="0.8"/>
      </g>

      <!-- 浮云小肥猫专属：粉嫩小鼻尖 + 柔和浅棕微胡须 -->
      <g class="only-cat">
        <path d="M126 121 Q130 119 134 121 Q130 126 126 121 Z" fill="#F2948A"/>
        <path d="M84 123 L73 121 M84 129 L74 131" stroke="#DFC0AE" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M176 123 L187 121 M176 129 L186 131" stroke="#DFC0AE" stroke-width="2.4" stroke-linecap="round"/>
      </g>

      <!-- ====== 5 组克制高级微表情 ====== -->
      <!-- 1. normal：水润深眸大眼 + 治愈浅微笑（支持自然随机眨眼） -->
      <g class="expr expr-normal" opacity="1">
        <g class="eyes-open">
          <!-- 海豹深蓝水润大眼 -->
          <g class="only-seal">
            <ellipse cx="104" cy="111" rx="9.5" ry="11.2" fill="url(#sealEye-${uid})"/>
            <circle cx="101" cy="107" r="3.6" fill="#FFFFFF"/>
            <circle cx="108" cy="115" r="1.8" fill="#FFFFFF" opacity="0.85"/>
            <ellipse cx="156" cy="111" rx="9.5" ry="11.2" fill="url(#sealEye-${uid})"/>
            <circle cx="153" cy="107" r="3.6" fill="#FFFFFF"/>
            <circle cx="160" cy="115" r="1.8" fill="#FFFFFF" opacity="0.85"/>
          </g>
          <!-- 肥猫暖棕大眼 -->
          <g class="only-cat">
            <ellipse cx="104" cy="111" rx="9.8" ry="11.2" fill="url(#catEye-${uid})"/>
            <circle cx="101" cy="107" r="3.7" fill="#FFFFFF"/>
            <circle cx="108" cy="115" r="1.8" fill="#FFFFFF" opacity="0.85"/>
            <ellipse cx="156" cy="111" rx="9.8" ry="11.2" fill="url(#catEye-${uid})"/>
            <circle cx="153" cy="107" r="3.7" fill="#FFFFFF"/>
            <circle cx="160" cy="115" r="1.8" fill="#FFFFFF" opacity="0.85"/>
          </g>
        </g>
        <g class="eyes-blink" opacity="0">
          <path d="M94 112 Q104 118 114 112" fill="none" stroke="#1E3F73" stroke-width="3.2" stroke-linecap="round" class="only-seal"/>
          <path d="M146 112 Q156 118 166 112" fill="none" stroke="#1E3F73" stroke-width="3.2" stroke-linecap="round" class="only-seal"/>
          <path d="M94 112 Q104 118 114 112" fill="none" stroke="#4D3228" stroke-width="3.2" stroke-linecap="round" class="only-cat"/>
          <path d="M146 112 Q156 118 166 112" fill="none" stroke="#4D3228" stroke-width="3.2" stroke-linecap="round" class="only-cat"/>
        </g>
        <path class="only-seal" d="M123 130 Q126.5 134 130 130 Q133.5 134 137 130" fill="none" stroke="#254C88" stroke-width="2.6" stroke-linecap="round"/>
        <path class="only-cat" d="M122 128 Q126 133 130 128 Q134 133 138 128" fill="none" stroke="#5D3D30" stroke-width="2.6" stroke-linecap="round"/>
      </g>

      <!-- 2. digging / scanning：专注探索星光大眼 + 好奇小 o 嘴 -->
      <g class="expr expr-digging" opacity="0">
        <g class="only-seal">
          <ellipse cx="106" cy="111" rx="9.8" ry="11.4" fill="url(#sealEye-${uid})"/>
          <circle cx="109" cy="107" r="3.8" fill="#FFFFFF"/>
          <circle cx="102" cy="115" r="1.7" fill="#FFFFFF" opacity="0.85"/>
          <ellipse cx="158" cy="111" rx="9.8" ry="11.4" fill="url(#sealEye-${uid})"/>
          <circle cx="161" cy="107" r="3.8" fill="#FFFFFF"/>
          <circle cx="154" cy="115" r="1.7" fill="#FFFFFF" opacity="0.85"/>
          <ellipse cx="130" cy="132" rx="4.2" ry="4.6" fill="#2A5190"/>
          <ellipse cx="130" cy="133.5" rx="2.4" ry="2" fill="#FF9BAE"/>
        </g>
        <g class="only-cat">
          <ellipse cx="106" cy="111" rx="9.8" ry="11.4" fill="url(#catEye-${uid})"/>
          <circle cx="109" cy="107" r="3.8" fill="#FFFFFF"/>
          <circle cx="102" cy="115" r="1.7" fill="#FFFFFF" opacity="0.85"/>
          <ellipse cx="158" cy="111" rx="9.8" ry="11.4" fill="url(#catEye-${uid})"/>
          <circle cx="161" cy="107" r="3.8" fill="#FFFFFF"/>
          <circle cx="154" cy="115" r="1.7" fill="#FFFFFF" opacity="0.85"/>
          <ellipse cx="130" cy="131" rx="4.2" ry="4.6" fill="#5D3D30"/>
          <ellipse cx="130" cy="132.5" rx="2.4" ry="2" fill="#FF9BAE"/>
        </g>
      </g>

      <!-- 3. spotted：惊喜闪亮大眼 + 甜甜小张嘴 -->
      <g class="expr expr-spotted" opacity="0">
        <g class="only-seal">
          <ellipse cx="104" cy="110" rx="10.4" ry="12" fill="url(#sealEye-${uid})"/>
          <path d="M101 103 L103 107 L107 109 L103 111 L101 115 L99 111 L95 109 L99 107 Z" fill="#FFFFFF"/>
          <ellipse cx="156" cy="110" rx="10.4" ry="12" fill="url(#sealEye-${uid})"/>
          <path d="M153 103 L155 107 L159 109 L155 111 L153 115 L151 111 L147 109 L151 107 Z" fill="#FFFFFF"/>
          <path d="M123 129 Q130 140 137 129 Z" fill="#FF8FA3"/>
        </g>
        <g class="only-cat">
          <ellipse cx="104" cy="110" rx="10.4" ry="12" fill="url(#catEye-${uid})"/>
          <path d="M101 103 L103 107 L107 109 L103 111 L101 115 L99 111 L95 109 L99 107 Z" fill="#FFFFFF"/>
          <ellipse cx="156" cy="110" rx="10.4" ry="12" fill="url(#catEye-${uid})"/>
          <path d="M153 103 L155 107 L159 109 L155 111 L153 115 L151 111 L147 109 L151 107 Z" fill="#FFFFFF"/>
          <path d="M123 128 Q130 139 137 128 Z" fill="#FF8FA3"/>
        </g>
      </g>

      <!-- 4. pulling：用力憋气 > < 可爱表情 -->
      <g class="expr expr-pulling" opacity="0">
        <path class="only-seal" d="M96 105 L110 112 L96 119" fill="none" stroke="#183A70" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="only-seal" d="M164 105 L150 112 L164 119" fill="none" stroke="#183A70" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="only-seal" d="M122 132 Q126 128 130 132 Q134 128 138 132" fill="none" stroke="#183A70" stroke-width="2.8" stroke-linecap="round"/>

        <path class="only-cat" d="M96 105 L110 112 L96 119" fill="none" stroke="#4D3228" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="only-cat" d="M164 105 L150 112 L164 119" fill="none" stroke="#4D3228" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path class="only-cat" d="M122 131 Q126 127 130 131 Q134 127 138 131" fill="none" stroke="#4D3228" stroke-width="2.8" stroke-linecap="round"/>
      </g>

      <!-- 5. cheer：开心弯月笑眼 ^ ^ + 快乐小张嘴（打 Call / 欢呼 / 抛投） -->
      <g class="expr expr-cheer" opacity="0">
        <path class="only-seal" d="M94 114 Q104 101 114 114" fill="none" stroke="#183A70" stroke-width="3.8" stroke-linecap="round"/>
        <path class="only-seal" d="M146 114 Q156 101 166 114" fill="none" stroke="#183A70" stroke-width="3.8" stroke-linecap="round"/>
        <path class="only-seal" d="M122 129 Q130 142 138 129 Z" fill="#FF8FA3"/>

        <path class="only-cat" d="M94 114 Q104 101 114 114" fill="none" stroke="#4D3228" stroke-width="3.8" stroke-linecap="round"/>
        <path class="only-cat" d="M146 114 Q156 101 166 114" fill="none" stroke="#4D3228" stroke-width="3.8" stroke-linecap="round"/>
        <path class="only-cat" d="M122 128 Q130 141 138 128 Z" fill="#FF8FA3"/>
      </g>

      <!-- 6. concerned：细心关切（partial_fail 态） -->
      <g class="expr expr-concerned" opacity="0">
        <g class="only-seal">
          <ellipse cx="104" cy="112" rx="9" ry="10.2" fill="url(#sealEye-${uid})"/>
          <circle cx="102" cy="109" r="3.2" fill="#FFFFFF"/>
          <ellipse cx="156" cy="112" rx="9" ry="10.2" fill="url(#sealEye-${uid})"/>
          <circle cx="154" cy="109" r="3.2" fill="#FFFFFF"/>
          <path d="M96 98 Q104 95 111 99" fill="none" stroke="#1E4680" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M164 98 Q156 95 149 99" fill="none" stroke="#1E4680" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M125 133 Q130 130 135 133" fill="none" stroke="#1E4680" stroke-width="2.5" stroke-linecap="round"/>
        </g>
        <g class="only-cat">
          <ellipse cx="104" cy="112" rx="9" ry="10.2" fill="url(#catEye-${uid})"/>
          <circle cx="102" cy="109" r="3.2" fill="#FFFFFF"/>
          <ellipse cx="156" cy="112" rx="9" ry="10.2" fill="url(#catEye-${uid})"/>
          <circle cx="154" cy="109" r="3.2" fill="#FFFFFF"/>
          <path d="M96 98 Q104 95 111 99" fill="none" stroke="#5D3D30" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M164 98 Q156 95 149 99" fill="none" stroke="#5D3D30" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M125 132 Q130 129 135 132" fill="none" stroke="#5D3D30" stroke-width="2.5" stroke-linecap="round"/>
        </g>
      </g>

      <!-- 轻盈头顶情绪特效（发现惊叹光点 / 用力水滴） -->
      <g class="rig-fx fx-exclaim" opacity="0">
        <rect x="180" y="42" width="8" height="24" rx="4" transform="rotate(14 184 54)" fill="url(#sparkleGold-${uid})"/>
        <circle cx="180" cy="74" r="4.5" fill="url(#sparkleGold-${uid})"/>
      </g>
      <g class="rig-fx fx-sweat" opacity="0">
        <path d="M190 76 C195 85, 200 91, 198 98 C196 104, 187 104, 185 98 C183 91, 187 85, 190 76 Z"
              fill="url(#sparkleCyan-${uid})"/>
        <ellipse cx="189" cy="92" rx="1.8" ry="3.2" fill="#FFFFFF" opacity="0.82"/>
      </g>
    </g>

    <!-- ==================== 5. 左右圆润前鳍 / 小猫爪（位于身体前侧） ==================== -->
    <g class="rig-arm-l">
      <g class="only-seal">
        <path d="M84 156 C60 164, 52 184, 65 192 C78 199, 96 184, 96 168 Z"
              fill="url(#sealFin-${uid})"/>
        <path d="M68 176 C72 169, 80 165, 86 164" fill="none" stroke="#C8E6FF" stroke-width="2.8" stroke-linecap="round" opacity="0.5"/>
      </g>
      <g class="only-cat">
        <path d="M86 158 C64 162, 58 180, 70 189 C82 197, 98 184, 98 168 Z"
              fill="url(#catBody-${uid})"/>
        <circle cx="74" cy="180" r="4" fill="#FFCBC2" opacity="0.72"/>
      </g>
    </g>

    <g class="rig-arm-r">
      <g class="only-seal">
        <path d="M176 156 C200 164, 208 184, 195 192 C182 199, 164 184, 164 168 Z"
              fill="url(#sealFin-${uid})"/>
        <path d="M192 176 C188 169, 180 165, 174 164" fill="none" stroke="#C8E6FF" stroke-width="2.8" stroke-linecap="round" opacity="0.5"/>
      </g>
      <g class="only-cat">
        <path d="M174 158 C196 162, 202 180, 190 189 C178 197, 162 184, 162 168 Z"
              fill="url(#catBody-${uid})"/>
        <circle cx="186" cy="180" r="4" fill="#FFCBC2" opacity="0.72"/>
      </g>
    </g>

    <!-- ==================== 6. 最顶层前景道具层（彻底杜绝被头部遮挡穿模！） ==================== -->
    <g class="rig-front-props">
      <!-- ① 全新悬浮冰晶探测镜（scanning / digging 时悬浮于角色身前右侧，玻璃拟态无黑边！） -->
      <g class="rig-prop prop-magnifier" opacity="0" filter="url(#softGlow-${uid})">
        <g class="prop-mag-inner" transform="translate(184, 146)">
          <!-- 外圈柔光雷达探测光波 -->
          <path d="M-24 -22 A34 34 0 0 1 20 -26" fill="none" stroke="#6EC5FF" stroke-width="2.6" stroke-linecap="round" opacity="0.65"/>
          <path d="M24 -18 A31 31 0 0 1 29 8" fill="none" stroke="#52DFC2" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
          <!-- 冰蓝流线晶柄（朝向小鳍自然握持方向，绝不穿头） -->
          <rect x="-28" y="14" width="11" height="32" rx="5.5" transform="rotate(42 -22 30)" fill="url(#crystalHandle-${uid})"/>
          <rect x="-25" y="18" width="3.2" height="20" rx="1.6" transform="rotate(42 -22 30)" fill="#FFFFFF" opacity="0.45"/>
          <!-- 珠光银蓝流线镜框 -->
          <circle cx="0" cy="0" r="25" fill="url(#crystalRim-${uid})"/>
          <!-- 透明冰晶曲面镜片 -->
          <circle cx="0" cy="0" r="19.5" fill="url(#crystalGlass-${uid})"/>
          <!-- 45° 双道清透玻璃反光条 -->
          <path d="M-12 -6 L-4 -14" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="round" opacity="0.88"/>
          <path d="M-8 6 L8 -10" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" opacity="0.46"/>
          <!-- 镜内扫描微光十字星 -->
          <path d="M8 5 L9.8 8.5 L13.5 10 L9.8 11.5 L8 15 L6.2 11.5 L2.5 10 L6.2 8.5 Z" fill="#FFFFFF" opacity="0.92"/>
        </g>
      </g>

      <!-- ② 整理云朵收纳盒（confirm 态抱在身前，现代柔光 2.5D 无粗黑边） -->
      <g class="rig-prop prop-box" opacity="0" filter="url(#warmGlow-${uid})">
        <g transform="translate(130, 186)">
          <rect x="-26" y="-30" width="22" height="22" rx="5" transform="rotate(-10 -15 -19)" fill="#FFFFFF"/>
          <rect x="-8" y="-34" width="26" height="24" rx="5" transform="rotate(4 5 -22)" fill="#FFE6B8"/>
          <rect x="10" y="-28" width="20" height="22" rx="5" transform="rotate(12 20 -17)" fill="#BCE7FF"/>
          <rect x="-36" y="-12" width="72" height="40" rx="12" fill="url(#softBoxFront-${uid})"/>
          <path d="M-36 -8 Q0 0 36 -8 L36 -12 Q0 -18 -36 -12 Z" fill="#FBE1C2"/>
          <rect x="-12" y="2" width="24" height="6" rx="3" fill="#FFFFFF" opacity="0.65"/>
        </g>
      </g>

      <!-- ③ 透明磨砂极光状态板（partial_fail 态悬浮于左前侧） -->
      <g class="rig-prop prop-clipboard" opacity="0" filter="url(#softGlow-${uid})">
        <g transform="translate(68, 166) rotate(-10)">
          <rect x="-22" y="-28" width="44" height="56" rx="11" fill="#FFFFFF" opacity="0.96"/>
          <rect x="-22" y="-28" width="44" height="56" rx="11" fill="none" stroke="#CFE3FA" stroke-width="1.8"/>
          <rect x="-10" y="-32" width="20" height="9" rx="4.5" fill="url(#crystalHandle-${uid})"/>
          <path d="M-11 -10 L-7 -6 L0 -13" fill="none" stroke="#36B58B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="5" y="-11" width="11" height="4" rx="2" fill="#D4E2F2"/>
          <path d="M-11 4 L-7 8 L0 1" fill="none" stroke="#36B58B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="5" y="3" width="11" height="4" rx="2" fill="#D4E2F2"/>
          <circle cx="-6" cy="17" r="3.6" fill="#F2846B"/>
          <rect x="5" y="15" width="11" height="4" rx="2" fill="#F5D3CA"/>
        </g>
      </g>

      <!-- ④ 薄荷羽毛小扫帚（仅 broom_sweep 扫进桶 / success / cancelled 显现，待机纯享清爽！） -->
      <g class="rig-prop prop-broom" opacity="0" filter="url(#softGlow-${uid})">
        <g transform="translate(198, 168) rotate(12)">
          <rect x="-4.5" y="-62" width="9" height="78" rx="4.5" fill="url(#softBroomStick-${uid})"/>
          <rect x="-11" y="12" width="22" height="9" rx="4.5" fill="#70B9FF"/>
          <path d="M-9 21 L-22 56 Q-11 52 -5 59 Q1 53 7 59 Q13 52 22 56 L9 21 Z"
                fill="url(#softBroomBristle-${uid})"/>
        </g>
      </g>

      <!-- ⑤ 极光四芒星与漂浮光泡（cleaning 打 Call / success 欢呼时显现，绝无粗黑边） -->
      <g class="rig-prop prop-sparkles" opacity="0">
        <path d="M44 58 L48 70 L60 74 L48 78 L44 90 L40 78 L28 74 L40 70 Z" fill="url(#sparkleGold-${uid})"/>
        <path d="M216 54 L219 64 L229 67 L219 70 L216 80 L213 70 L203 67 L213 64 Z" fill="url(#sparkleCyan-${uid})"/>
        <path d="M222 126 L225 133 L232 136 L225 139 L222 146 L219 139 L212 136 L219 133 Z" fill="url(#sparkleGold-${uid})"/>
        <circle cx="48" cy="128" r="6" fill="url(#sparkleCyan-${uid})" opacity="0.82"/>
        <circle cx="64" cy="48" r="3.5" fill="#FFABC0" opacity="0.85"/>
      </g>
    </g>
  </g>
</svg>
`;
}

export class CuteMascotRig {
  constructor(mountEl, { characterId = 'mochi', motion = 'standard', pose = 'idle' } = {}) {
    this.mountEl = mountEl;
    this.uid = `rig${uidSeed++}`;
    this.characterId = characterId;
    this.motion = motion;
    this.pose = pose;

    this.rafId = null;
    this.t = 0;
    this.lastTime = 0;
    this.blinkTimer = 0;
    this.nextBlinkAt = 1.8 + Math.random() * 2.2;

    // 独立二阶弹簧物理（海豹水珠/小泡 或 肥猫双耳 + 尾巴）
    this.spring = {
      earL: { val: 0, vel: 0 },
      earR: { val: 0, vel: 0 },
      tail: { val: 0, vel: 0 }
    };

    this.mountEl.innerHTML = buildMascotMarkup(this.uid);
    this.svg = this.mountEl.querySelector('svg');

    this.el = {
      shadow: this.svg.querySelector('.rig-shadow'),
      root: this.svg.querySelector('.rig-root'),
      head: this.svg.querySelector('.rig-head'),
      earL: this.svg.querySelector('.rig-ear-l'),
      earR: this.svg.querySelector('.rig-ear-r'),
      tail: this.svg.querySelector('.rig-tail'),
      armL: this.svg.querySelector('.rig-arm-l'),
      armR: this.svg.querySelector('.rig-arm-r'),
      footL: this.svg.querySelector('.rig-foot-l'),
      footR: this.svg.querySelector('.rig-foot-r'),
      magInner: this.svg.querySelector('.prop-mag-inner'),
      eyesOpen: this.svg.querySelector('.eyes-open'),
      eyesBlink: this.svg.querySelector('.eyes-blink'),
      blushStrong: this.svg.querySelectorAll('.blush-strong'),
      exprs: {
        normal: this.svg.querySelector('.expr-normal'),
        digging: this.svg.querySelector('.expr-digging'),
        spotted: this.svg.querySelector('.expr-spotted'),
        pulling: this.svg.querySelector('.expr-pulling'),
        cheer: this.svg.querySelector('.expr-cheer'),
        concerned: this.svg.querySelector('.expr-concerned')
      },
      props: {
        magnifier: this.svg.querySelector('.prop-magnifier'),
        broom: this.svg.querySelector('.prop-broom'),
        box: this.svg.querySelector('.prop-box'),
        clipboard: this.svg.querySelector('.prop-clipboard'),
        sparkles: this.svg.querySelector('.prop-sparkles')
      },
      fx: {
        exclaim: this.svg.querySelector('.fx-exclaim'),
        sweat: this.svg.querySelector('.fx-sweat')
      }
    };

    this.setCharacter(this.characterId);
    this.setPose(this.pose);
    this._renderPoseFrame(0, 0.016);
    if (this.motion !== 'static') {
      this.start();
    }
  }

  setCharacter(characterId) {
    this.characterId = characterId === 'yuzu' ? 'yuzu' : 'mochi';
    // 兼容沿用 mochi/yuzu ID：mochi = 极光小海豹「啵啵」（默认主推），yuzu = 浮云小肥猫「糯糯」
    const isCat = this.characterId === 'yuzu';
    this.svg.querySelectorAll('.only-seal').forEach((n) => {
      n.style.display = isCat ? 'none' : '';
    });
    this.svg.querySelectorAll('.only-cat').forEach((n) => {
      n.style.display = isCat ? '' : 'none';
    });
    if (this.el.shadow) {
      this.el.shadow.setAttribute('fill', isCat ? '#8C5B44' : '#2A518A');
    }
  }

  setMotion(motion) {
    this.motion = motion || 'standard';
    if (this.motion === 'static') {
      this.stop();
      this._renderPoseFrame(0, 0.016);
    } else {
      this.start();
    }
  }

  setPose(poseName) {
    this.pose = poseName || 'idle';
    this.t = 0;
    this._syncPoseVisuals();
    if (this.motion === 'static') {
      this._renderPoseFrame(0, 0.016);
    }
  }

  _setExpr(name) {
    for (const [k, node] of Object.entries(this.el.exprs)) {
      if (node) node.setAttribute('opacity', k === name ? '1' : '0');
    }
  }

  _setProps(activeList) {
    const set = new Set(activeList);
    for (const [k, node] of Object.entries(this.el.props)) {
      if (node) node.setAttribute('opacity', set.has(k) ? '1' : '0');
    }
  }

  _setFx(activeList) {
    const set = new Set(activeList);
    for (const [k, node] of Object.entries(this.el.fx)) {
      if (node) node.setAttribute('opacity', set.has(k) ? '1' : '0');
    }
  }

  _syncPoseVisuals() {
    const p = this.pose;
    const isStrongBlush = p === 'pulling' || p === 'cheer' || p === 'success' || p === 'throwing' || p === 'cleaning';
    for (const b of this.el.blushStrong) {
      b.setAttribute('opacity', isStrongBlush ? '1' : '0');
    }

    switch (p) {
      case 'scanning':
      case 'digging':
        this._setExpr('digging');
        this._setProps(['magnifier']);
        this._setFx([]);
        break;
      case 'spotted':
        this._setExpr('spotted');
        this._setProps([]);
        this._setFx(['exclaim']);
        break;
      case 'dive':
        this._setExpr('cheer');
        this._setProps([]);
        this._setFx([]);
        break;
      case 'peek':
        this._setExpr('digging');
        this._setProps([]);
        this._setFx([]);
        break;
      case 'pulling':
        this._setExpr('pulling');
        this._setProps([]);
        this._setFx(['sweat']);
        break;
      case 'carry':
        this._setExpr('spotted');
        this._setProps([]);
        this._setFx([]);
        break;
      case 'broom_sweep':
        this._setExpr('cheer');
        this._setProps(['broom']);
        this._setFx([]);
        break;
      case 'cleaning':
        // 清理阶段右侧 3D 开源舞者热舞，左侧原创萌宠高举小鳍/小爪跟节拍欢呼打 Call！
        this._setExpr('cheer');
        this._setProps(['sparkles']);
        this._setFx([]);
        break;
      case 'throwing':
      case 'resume':
        this._setExpr('cheer');
        this._setProps([]);
        this._setFx([]);
        break;
      case 'confirm':
        this._setExpr('spotted');
        this._setProps(['box']);
        this._setFx([]);
        break;
      case 'success':
        this._setExpr('cheer');
        this._setProps(['sparkles']);
        this._setFx([]);
        break;
      case 'partial_fail':
        this._setExpr('concerned');
        this._setProps(['clipboard']);
        this._setFx([]);
        break;
      case 'protect':
        this._setExpr('normal');
        this._setProps([]);
        this._setFx([]);
        break;
      case 'empty':
      case 'cancelled':
      case 'idle':
      default:
        // 待机态保持极简纯粹、无杂乱道具干扰，直追现代科技品牌吉祥物高级感
        this._setExpr('normal');
        this._setProps([]);
        this._setFx([]);
        break;
    }
  }

  _stepSpring(s, target, dt, stiffness = 135, damping = 13) {
    const force = (target - s.val) * stiffness;
    s.vel = (s.vel + force * dt) * Math.exp(-damping * dt);
    s.val += s.vel * dt;
    return s.val;
  }

  _renderPoseFrame(t, dt) {
    const amp = this.motion === 'static' ? 0 : this.motion === 'light' ? 0.42 : 1;
    let tx = 0;
    let ty = 0;
    let rot = 0;
    let sx = 1;
    let sy = 1;
    let headRot = 0;
    let headY = 0;
    let armL = 0;
    let armR = 0;
    let footL = 0;
    let footR = 0;
    let earTargetL = 0;
    let earTargetR = 0;
    let tailTarget = 0;
    let magDx = 0;
    let magDy = 0;
    let magRot = 0;

    const p = this.pose;

    if (p === 'idle' || p === 'empty' || p === 'cancelled') {
      const b = Math.sin(t * 2.5) * amp;
      sy = 1 + b * 0.024;
      sx = 1 - b * 0.016;
      ty = -b * 2.2;
      headRot = Math.sin(t * 1.4) * 2.6 * amp;
      armL = p === 'empty' ? 34 : Math.sin(t * 2.3) * 8 * amp;
      armR = p === 'empty' ? -34 : -Math.sin(t * 2.3 + 0.6) * 8 * amp;
      earTargetL = -headRot * 0.8 - b * 5;
      earTargetR = -headRot * 0.8 + b * 5;
      tailTarget = Math.sin(t * 4.4) * 14 * amp;
    } else if (p === 'scanning' || p === 'digging') {
      const run = Math.sin(t * 8.4) * amp;
      const sway = Math.sin(t * 3.8) * amp;
      rot = 4 + sway * 4;
      tx = sway * 4;
      ty = Math.abs(run) * -4.5;
      headRot = 3 + sway * 5;
      headY = 2;
      armL = 12 + run * 12;
      armR = -18 + Math.sin(t * 5.2) * 10 * amp;
      footL = run * 12;
      footR = -run * 12;
      earTargetL = 10 + sway * 10;
      earTargetR = -10 + sway * 10;
      tailTarget = Math.sin(t * 10) * 18 * amp;
      // 前景水晶探测镜轻盈漂浮做柔和扫描圆弧
      magDx = Math.cos(t * 3.8) * 6 * amp;
      magDy = Math.sin(t * 5.2) * 7 * amp;
      magRot = Math.sin(t * 3.8) * 9 * amp;
    } else if (p === 'spotted') {
      const pop = Math.sin(Math.min(1, t * 4.2) * Math.PI) * amp;
      ty = -14 * pop;
      sy = 1 + pop * 0.08;
      sx = 1 - pop * 0.055;
      armL = 28 * amp;
      armR = -28 * amp;
      earTargetL = 16 * pop + 6;
      earTargetR = -16 * pop - 6;
      tailTarget = Math.sin(t * 15) * 20 * amp;
    } else if (p === 'dive') {
      const arc = Math.sin(t * 7.5) * amp;
      rot = -26 + arc * 7;
      ty = -15 * Math.abs(arc);
      sx = 0.93;
      sy = 1.08;
      armL = 48;
      armR = -48;
      footL = 22;
      footR = -16;
      earTargetL = 24;
      earTargetR = -24;
      tailTarget = -22;
    } else if (p === 'peek') {
      const look = Math.sin(t * 5.0) * amp;
      headRot = look * 10;
      ty = Math.sin(t * 3.2) * 3 * amp;
      earTargetL = 8 + look * 8;
      earTargetR = -8 + look * 8;
    } else if (p === 'pulling') {
      const tug = Math.sin(t * 14.5) * amp;
      rot = 12 + tug * 4.5;
      tx = 5 + tug * 4;
      sx = 1.04 + tug * 0.03;
      sy = 0.95 - tug * 0.03;
      headRot = 6 + tug * 3.5;
      armL = 30 + tug * 10;
      armR = 48 + tug * 10;
      footL = -12 + tug * 5;
      footR = 12 - tug * 5;
      earTargetL = 18 + tug * 10;
      earTargetR = 12 + tug * 10;
      tailTarget = Math.sin(t * 16) * 16 * amp;
    } else if (p === 'carry') {
      const waddle = Math.sin(t * 10.5) * amp;
      rot = waddle * 6.5;
      ty = -Math.abs(waddle) * 5.5;
      armL = 46;
      armR = -46;
      footL = waddle * 16;
      footR = -waddle * 16;
      earTargetL = 10 + waddle * 10;
      earTargetR = -10 + waddle * 10;
      tailTarget = waddle * 22;
    } else if (p === 'throwing') {
      const swing = Math.sin(Math.min(1, t * 2.8) * Math.PI) * amp;
      rot = 12 * swing;
      ty = -12 * swing;
      sy = 1 + 0.06 * swing;
      armR = -58 * swing;
      armL = 28 * swing;
      earTargetL = 18 * swing;
      earTargetR = -20 * swing;
      tailTarget = Math.sin(t * 14) * 24 * amp;
    } else if (p === 'broom_sweep') {
      const sw = Math.sin(t * 9.0) * amp;
      rot = sw * 8;
      tx = sw * 6;
      sy = 1 + Math.abs(sw) * 0.03;
      armR = -12 + sw * 28;
      armL = 12 + sw * 14;
      earTargetL = 8 - sw * 12;
      earTargetR = -8 - sw * 12;
      tailTarget = sw * 22;
    } else if (p === 'cleaning') {
      const beat = Math.sin(t * 6.6) * amp;
      const bounce = Math.abs(Math.sin(t * 6.6)) * amp;
      rot = beat * 7;
      ty = -10 * bounce;
      sy = 1 + (bounce - 0.3) * 0.065;
      sx = 1 - (bounce - 0.3) * 0.045;
      armL = 48 + beat * 20;
      armR = -48 + beat * 20;
      footL = beat * 12;
      footR = -beat * 12;
      earTargetL = 16 * bounce - beat * 10;
      earTargetR = -16 * bounce - beat * 10;
      tailTarget = beat * 26;
    } else if (p === 'protect') {
      const wave = Math.sin(t * 8.2) * amp;
      headRot = wave * 6;
      armL = 38 + wave * 16;
      armR = -38 - wave * 16;
      earTargetL = 8 + wave * 8;
      earTargetR = -8 + wave * 8;
      tailTarget = wave * 14;
    } else if (p === 'confirm') {
      const b = Math.sin(t * 3.2) * amp;
      ty = -4 * Math.abs(b);
      headRot = Math.sin(t * 1.8) * 3.2 * amp;
      armL = 18;
      armR = -18;
      earTargetL = 5 - headRot;
      earTargetR = -5 - headRot;
      tailTarget = Math.sin(t * 6.8) * 16 * amp;
    } else if (p === 'success' || p === 'resume') {
      const hop = Math.abs(Math.sin(t * 5.6)) * amp;
      ty = -13 * hop;
      sy = 1 + (hop - 0.35) * 0.08;
      sx = 1 - (hop - 0.35) * 0.055;
      armL = 46 + hop * 18;
      armR = -46 - hop * 18;
      earTargetL = 20 * hop;
      earTargetR = -20 * hop;
      tailTarget = Math.sin(t * 13) * 24 * amp;
    } else if (p === 'partial_fail') {
      const b = Math.sin(t * 2.2) * amp;
      headRot = -3.5 + b * 2.5;
      headY = 1.5;
      armL = 10;
      armR = -6 + b * 4;
      earTargetL = -6;
      earTargetR = 6;
      tailTarget = Math.sin(t * 3) * 6 * amp;
    }

    const earL =
      this.motion === 'static' ? earTargetL : this._stepSpring(this.spring.earL, earTargetL, dt);
    const earR =
      this.motion === 'static' ? earTargetR : this._stepSpring(this.spring.earR, earTargetR, dt);
    const tail =
      this.motion === 'static' ? tailTarget : this._stepSpring(this.spring.tail, tailTarget, dt, 150, 11);

    // 自然随机眨眼
    if (this.motion !== 'static') {
      this.nextBlinkAt -= dt;
      if (this.nextBlinkAt <= 0) {
        this.blinkTimer = 0.14;
        this.nextBlinkAt = 2.4 + Math.random() * 2.6;
      }
      if (this.blinkTimer > 0) {
        this.blinkTimer -= dt;
        this.el.eyesOpen.setAttribute('opacity', '0');
        this.el.eyesBlink.setAttribute('opacity', '1');
      } else {
        this.el.eyesOpen.setAttribute('opacity', '1');
        this.el.eyesBlink.setAttribute('opacity', '0');
      }
    } else {
      this.el.eyesOpen.setAttribute('opacity', '1');
      this.el.eyesBlink.setAttribute('opacity', '0');
    }

    const shadowScale = Math.max(0.68, 1 + ty * 0.014);
    this.el.shadow.setAttribute(
      'transform',
      `translate(130 232) scale(${shadowScale.toFixed(3)} 1) translate(-130 -232)`
    );

    this.el.root.setAttribute(
      'transform',
      `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) translate(130 228) rotate(${rot.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-130 -228)`
    );
    this.el.head.setAttribute(
      'transform',
      `translate(0 ${headY.toFixed(2)}) rotate(${headRot.toFixed(2)} 130 132)`
    );

    // 海豹头顶水珠以浮动位移表达弹性，肥猫双耳以耳根旋转表达弹性
    if (this.characterId === 'mochi') {
      const floatY = (Math.sin(t * 3.4) * 4.5 - earL * 0.18) * amp;
      const bubbleY = (Math.cos(t * 2.8) * 3.5 + earR * 0.14) * amp;
      this.el.earL.setAttribute('transform', `translate(0 ${floatY.toFixed(2)})`);
      this.el.earR.setAttribute('transform', `translate(0 ${bubbleY.toFixed(2)})`);
    } else {
      this.el.earL.setAttribute('transform', `rotate(${earL.toFixed(2)} 92 78)`);
      this.el.earR.setAttribute('transform', `rotate(${earR.toFixed(2)} 168 78)`);
    }

    this.el.tail.setAttribute('transform', `rotate(${tail.toFixed(2)} 168 192)`);
    this.el.armL.setAttribute('transform', `rotate(${armL.toFixed(2)} 88 164)`);
    this.el.armR.setAttribute('transform', `rotate(${armR.toFixed(2)} 172 164)`);
    this.el.footL.setAttribute('transform', `rotate(${footL.toFixed(2)} 106 214)`);
    this.el.footR.setAttribute('transform', `rotate(${footR.toFixed(2)} 154 214)`);

    if (this.el.magInner) {
      this.el.magInner.setAttribute(
        'transform',
        `translate(${(184 + magDx).toFixed(2)} ${(146 + magDy).toFixed(2)}) rotate(${magRot.toFixed(2)})`
      );
    }
  }

  start() {
    if (this.rafId !== null || this.motion === 'static') return;
    this.lastTime = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.t += dt;
      this._renderPoseFrame(this.t, dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.stop();
  }
}
