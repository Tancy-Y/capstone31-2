const axios = require('axios');

async function analyzeTweets() {
    try {
        // 1. get newest data
        const response = await axios.get('https://web-ext-api-8f9898463580.herokuapp.com/addTweet');
        const tweets = response.data;

        // 2. Initialize the statistical structure
        const statistics = {
            twitterIdCounts: {},
            newsStatus: {
                'Fake': 0,
                'Not-Fake': 0,
                'Neutrally': 0
            },
            RreYouPro: {
                'Fake': { true: 0, false: 0 },
                'Not-Fake': { true: 0, false: 0 },
                'Neutrally': { true: 0, false: 0 }
            }
        };

        // 3. Traverse the data for statistics
        tweets.forEach(tweet => {
            const twitterId = tweet._id; 
            const status = tweet.NewsStatus;
            const isPro = tweet.whoAreYou === 'doctor';

            // 统计总数量
            statistics.newsStatus[status]++;
            
            // 统计专家情况
            statistics.areYouPro[status][isPro]++;

            // 记录每个TwitterId的出现次数
            if (!statistics.twitterIdCounts[twitterId]) {
                statistics.twitterIdCounts[twitterId] = {
                    status: status,
                    isPro: isPro
                };
            }
        });

        // 4. 计算重复的TwitterId数量
        const uniqueTwitterIds = Object.keys(statistics.twitterIdCounts);
        const duplicateCount = tweets.length - uniqueTwitterIds.length;

        return {
            totalTweets: tweets.length,
            duplicateTweets: duplicateCount,
            newsStatusDistribution: statistics.newsStatus,
            expertDistribution: statistics.areYouPro
        };

    } catch (error) {
        console.error('Error fetching or processing data:', error);
        throw error;
    }
}


// 使用示例
analyzeTweets()
    .then(result => {
        console.log('Total Tweets:', result.totalTweets);
        console.log('Duplicate Tweets:', result.duplicateTweets);
        console.log('News Status Distribution:', result.newsStatusDistribution);
        console.log('Expert Distribution:', result.expertDistribution);
    })
    .catch(console.error);
