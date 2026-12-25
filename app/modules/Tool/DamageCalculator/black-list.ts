export const DamageCalculatorSettings: {
  operator: {
    [name: string]: {
      disabled_skills: string[];
    };
  };
} = {
  operator: {
    新约能天使: {
      disabled_skills: ["skchr_angel2_1"],
    },
    Mon3tr: {
      disabled_skills: ["skchr_monstr_1", "skchr_monstr_2"],
    },
    维娜·维多利亚: {
      disabled_skills: ["skchr_siege2_1", "skchr_siege2_2"],
    },
    // 脚本里一技能的分支是空的，而且没有 break，会落进二技能的分支、给出二技能的数；三技能的分支是空的
    维什戴尔: {
      disabled_skills: ["skchr_wisdel_1", "skchr_wisdel_3"],
    },
    // 脚本里一、二技能的分支是空的；三技能的分支是照搬新约能天使 3 的（50 发子弹、间隔 1.3 秒、轰炸），和莱伊 3 的机制对不上，
    // 给出的数没有意义，也当没有实现。逐帧引擎三个技能都接了，界面上看引擎的结果
    莱伊: {
      disabled_skills: ["skchr_ray_1", "skchr_ray_2", "skchr_ray_3"],
    },
    玛恩纳: {
      disabled_skills: ["skchr_mlynar_1", "skchr_mlynar_2"],
    },
    // 安洁莉娜: {
    //   disabled_skills: ["skchr_aglina_1", "skchr_aglina_2", "skchr_aglina_3"],
    // },
    逻各斯: {
      disabled_skills: ["skchr_logos_1", "skchr_logos_2"],
    },
    银灰: {
      disabled_skills: ["skchr_svrash_1", "skchr_svrash_2"],
    },
  },
};
