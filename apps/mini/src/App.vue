<script lang="ts">
export default {}
</script>
<style>
page {
  background: #fafbf7;
  color: #203c33;
  font:
    30rpx/1.7 system-ui,
    sans-serif;
}
.page {
  padding: 28rpx 38rpx 90rpx;
}
.headline {
  font-size: 46rpx;
  line-height: 1.4;
  font-weight: 700;
  margin: 24rpx 0;
  overflow-wrap: anywhere;
}
.heading {
  font-size: 36rpx;
  font-weight: 650;
  margin: 24rpx 0 12rpx;
}
.muted {
  font-size: 26rpx;
  color: #60756a;
}
.small {
  font-size: 24rpx;
  color: #176b52;
}
.row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  flex-wrap: wrap;
}
.spread {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14rpx;
}
button {
  font: inherit;
  font-weight: 500;
  background: #176b52;
  color: white;
  margin: 24rpx 0;
  padding: 19rpx 30rpx;
  border-radius: 20rpx;
}
button::after {
  border: 0;
}
.link,
.pill {
  font-size: 27rpx;
  color: #176b52;
  padding: 10rpx 0;
}
.pill {
  padding: 8rpx 18rpx;
  border-radius: 32rpx;
  background: #e6efe7;
}
.pill.on {
  background: #176b52;
  color: white;
}
.card {
  padding: 24rpx 0;
  border-bottom: 1px solid #dfe8e1;
  overflow-wrap: anywhere;
}
.card .heading {
  margin: 12rpx 0;
}
input,
textarea {
  font: inherit;
  box-sizing: border-box;
  border: 1px solid #d6e3da;
  border-radius: 18rpx;
  padding: 16rpx 22rpx;
  background: white;
  width: 100%;
  height: auto;
  min-height: 84rpx;
  margin: 20rpx 0;
}
.alert {
  color: #954820;
  padding: 18rpx 0;
}
.empty {
  padding: 100rpx 12rpx;
  text-align: center;
  color: #63776c;
}
.photo {
  width: 100%;
  border-radius: 18rpx;
}
</style>
