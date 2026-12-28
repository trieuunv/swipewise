// Shapes copied from real responses of both sites, reduced to the fields that matter.
export const tiktokItem = (extra: object = {}) => ({
  id: '7721872116257328414',
  desc: 'women in dancehall',
  createTime: '1797888463',
  isAd: false,
  author: { id: '107955', uniqueId: 'tiktok', nickname: 'TikTok' },
  music: { playUrl: 'https://v16m.tiktokcdn.com/audio' },
  stats: { playCount: 17400000, diggCount: 53300, commentCount: 1725, shareCount: 352, collectCount: '4410' },
  statsV2: { playCount: '17400000', diggCount: '53300', commentCount: '1725', shareCount: '352', collectCount: '4410' },
  video: {
    width: 720, height: 1280, duration: 48, bitrate: 966358, codecType: 'h264',
    playAddr: 'https://v16-webapp-prime.tiktok.com/video/clean.mp4',
    downloadAddr: 'https://v16-webapp-prime.tiktok.com/video/watermarked.mp4',
    originCover: 'https://p16-common-sign.tiktokcdn.com/cover.jpeg',
    bitrateInfo: [{
      Bitrate: 966358, CodecType: 'h264',
      PlayAddr: { Width: 720, Height: 1280, UrlList: ['https://v16-webapp-prime.tiktok.com/video/clean.mp4'] },
    }],
  },
  ...extra,
});

export const awemeItem = (extra: object = {}) => ({
  aweme_id: '7708349458370530569',
  aweme_type: 0,
  desc: '黄瓜牛肉拌饭',
  create_time: 1790000000,
  author: { sec_uid: 'MS4wTEST', unique_id: 'xiaozheng', nickname: '小郑食记' },
  statistics: { play_count: 0, digg_count: 135, comment_count: 7, share_count: 2, collect_count: 3 },
  music: { play_url: { uri: 'https://sf6-cdn-tos.douyinstatic.com/a.mp3', url_list: ['https://sf6-cdn-tos.douyinstatic.com/a.mp3'] } },
  video: {
    width: 1080, height: 1920, duration: 98918, is_h265: 0,
    origin_cover: { url_list: ['https://p3-pc-sign.douyinpic.com/cover.jpeg'] },
    play_addr: { width: 1080, height: 1920, url_list: ['https://www.douyin.com/aweme/v1/playwm/?video_id=1'] },
    bit_rate: [{ bit_rate: 2000000, is_h265: 0, play_addr: { width: 1080, height: 1920, url_list: ['https://v26-web.douyinvod.com/clean.mp4'] } }],
  },
  ...extra,
});
