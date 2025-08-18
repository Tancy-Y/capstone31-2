const lastVoteTimestamps = {};
const voteCountPerTweet = {};
let statistics = {
    newsStatus: {
        'Fake': 0,
        'Not-Fake': 0,
        'Neutral': 0
    },
    whoAreYou: {
        'Fake': { true: 0, false: 0 },
        'Not-Fake': { true: 0, false: 0 },
        'Neutral': { true: 0, false: 0 }
    }
};

// Add news detect buttons(Fake/Not-Fake/Neutral)
function addNewsEvaluationButtons() {
    const tweets = document.querySelectorAll('article');
    tweets.forEach((tweet, index) => {
        if (tweet.querySelector('.news-evaluation-buttons')) return;

        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'news-evaluation-buttons';
        
        buttonContainer.style.cssText = `
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 10px;
            margin-top: 10px;
        `;
        //3 main function button create
        const fakeButton = document.createElement('button');
        fakeButton.innerText = 'Fake';
        // Special button color (if necessary)
        // fakeButton.style.backgroundColor = '#e74c3c';
        //fakeButton.style.color = '#ffffff';
        fakeButton.onclick = () => handleButtonClick('Fake', buttonContainer, tweet, tweets, index);

        const notFakeButton = document.createElement('button');
        notFakeButton.innerText = 'True';
        // Special button color (if necessary)
        // notFakeButton.style.backgroundColor = '#2ecc71';
        //notFakeButton.style.color = '#ffffff';
        notFakeButton.onclick = () => handleButtonClick('Not-Fake', buttonContainer, tweet, tweets, index);

        const neutralButton = document.createElement('button');
        neutralButton.innerText = 'Not Sure';
        // Special button color (if necessary)
        // neutralButton.style.backgroundColor = '#3498db';
        //neutralButton.style.color = '#ffffff';
        neutralButton.onclick = () => handleButtonClick('Neutral', buttonContainer, tweet, tweets, index);


        //call history button create
        const showResultButton = document.createElement('button');
        showResultButton.innerText = '\u{1F4CA} Result';
        // Special button color (if necessary)
        // showResultButton.style.backgroundColor = '#95a5a6';
        showResultButton.onclick = () => showTweetResult(buttonContainer, tweet, tweets, index);

        fakeButton.className = notFakeButton.className = neutralButton.className = showResultButton.className = 'custom-btn';

        buttonContainer.appendChild(fakeButton);
        buttonContainer.appendChild(notFakeButton);
        buttonContainer.appendChild(neutralButton);
        buttonContainer.appendChild(showResultButton);

        // Add the tooltip icon to show result
        const showTooltip = document.createElement('span');
        showTooltip.className = 'tooltip-icon';
        showTooltip.setAttribute('title', 'How do you think the current tweet is true? / View other people\'s opinions directly');
        showTooltip.innerText = '\u2753';
        showTooltip.style.display = 'inline-flex';
        showTooltip.style.alignItems = 'center';
        showTooltip.style.justifyContent = 'center';

        // make sure the hight consistent with custom-btn
        showTooltip.style.height = '40px'; 
        
        showTooltip.style.lineHeight = '1';
        showTooltip.style.fontSize = '18px';
        showTooltip.style.cursor = 'pointer';
        buttonContainer.appendChild(showTooltip);

        const actionBar = tweet.querySelector('[role="group"]');
        if (actionBar) {
            actionBar.parentNode.insertBefore(buttonContainer, actionBar.nextSibling);
        }
    });
}

//Handle the button click event and check the login status first
async function handleButtonClick(newsStatus, buttonContainer, tweet, tweets, currentIndex) {
    const { authToken } = await chrome.storage.local.get('authToken');
    if (!authToken) {
        //If not logged in yet, only the login prompt is displayed
        showLoginPrompt();
        return;
    }

    const tweetId = extractTweetId(tweet);
    const userId = await getCurrentUserId();
    const canVote = checkVoteFrequency(tweetId, userId);

    if (!canVote.allowed) {
        alert(`You are voting too frequently. Please wait ${canVote.remainingSeconds} seconds before voting again.`);
        return;
    }

    // Log in succeed and continue to process the news assessment
    handleNewsEvaluation(buttonContainer, newsStatus, tweet, tweets, currentIndex);
}

function showTweetResult(buttonContainer, tweet, tweets, currentIndex) {
    // call displayStatsUnderTweet
    displayStatsUnderTweet(tweet, ''); 
}

function handleVote(buttonContainer, tweet, tweets, currentIndex) {
    // Remove the button from the current tweet
    const existing = tweet.querySelector('.news-evaluation-buttons');
    if (existing) existing.remove();

    // The button to re-add all tweets (including the current tweet)
    addNewsEvaluationButtons();
}


// Click the "Handle News Evaluation" button
function handleNewsEvaluation(buttonContainer, newsStatus, tweet, tweets, currentIndex) {
    // Clear the original buttons
    buttonContainer.innerHTML = '';

    // Obtain the tweet content and ID
    const tweetContent = extractTweetContent(tweet);
    const tweetId = extractTweetId(tweet);

    // Display the loading status
    const loadingText = document.createElement('span');
    loadingText.innerText = 'Analyzing topic...';
    loadingText.className = 'loading-text';
    buttonContainer.appendChild(loadingText);

    // Call the OpenAI API to analyze the content
    analyzeTweetContent(tweetContent)
        .then(({ profession, topic, keywords, llmGenDescription, twitterProfileDescription }) => {
            buttonContainer.innerHTML = '';

            // Create question text and occupy a separate line
            const questionText = document.createElement('span');
            questionText.innerText = `Are you familiar with ${profession} area topic? `;
            questionText.className = 'question-text';
            questionText.style.display = 'block';
            questionText.style.width = '100%';
            questionText.style.textAlign = 'center';  // Center the problem
            questionText.style.marginBottom = '6px';  // The spacing between text and buttons
            buttonContainer.appendChild(questionText);

            // Create a button container
            const yesNoContainer = document.createElement('div');
            yesNoContainer.style.cssText = `
                display: flex;
                justify-content: center;
                gap: 10px;
                margin-top: 10px;
                flex-wrap: wrap;
            `;

            // create Yes button
            const yesButton = document.createElement('button');
            yesButton.innerText = 'Yes';
            yesButton.onclick = () =>
                saveTweetToDatabase(true, newsStatus, tweet, tweets, currentIndex, profession, topic, keywords, llmGenDescription, twitterProfileDescription);
            yesButton.className = 'custom-btn';
            //button color if needed
            // yesButton.style.backgroundColor = '#2ecc71';

            // create No button
            const noButton = document.createElement('button');
            noButton.innerText = 'No';
            noButton.onclick = () =>
                saveTweetToDatabase(false, newsStatus, tweet, tweets, currentIndex, profession, topic, keywords, llmGenDescription, twitterProfileDescription);
            noButton.className = 'custom-btn';
            //button color if needed
            // noButton.style.backgroundColor = '#e74c3c';

            yesNoContainer.appendChild(yesButton);
            yesNoContainer.appendChild(noButton);
            buttonContainer.appendChild(yesNoContainer);
        })
        .catch(error => {
            console.error('Error when analyzing tweets content:', error);

            if (error.message.includes('authenticated') || error.message.includes('Authentication failed')) {
                console.log('Authentication error handled by handleButtonClick.');
                return;
            }

            buttonContainer.innerHTML = '';

            const questionText = document.createElement('span');
            questionText.innerText = 'Are you expert in this area? ';
            questionText.className = 'question-text';
            questionText.style.display = 'block';
            questionText.style.width = '100%';
            questionText.style.textAlign = 'center';
            questionText.style.marginBottom = '6px';
            buttonContainer.appendChild(questionText);

            const yesNoContainer = document.createElement('div');
            yesNoContainer.style.cssText = `
                display: flex;
                justify-content: center;
                gap: 10px;
                margin-top: 10px;
                flex-wrap: wrap;
            `;

            const yesButton = document.createElement('button');
            yesButton.innerText = 'Yes';
            yesButton.onclick = () =>
                saveTweetToDatabase(true, newsStatus, tweet, tweets, currentIndex, 'professional', '', [], '', twitterProfileDescription);
            yesButton.className = 'custom-btn';
            yesButton.style.backgroundColor = '#2ecc71';

            const noButton = document.createElement('button');
            noButton.innerText = 'No';
            noButton.onclick = () =>
                saveTweetToDatabase(false, newsStatus, tweet, tweets, currentIndex, 'professional', '', [], '', twitterProfileDescription);
            noButton.className = 'custom-btn';
            noButton.style.backgroundColor = '#e74c3c';

            yesNoContainer.appendChild(yesButton);
            yesNoContainer.appendChild(noButton);
            buttonContainer.appendChild(yesNoContainer);
        });
}



// Extract the content of the tweet
function extractTweetContent(tweet) {
    const contentElements = tweet.querySelectorAll('[data-testid="tweetText"]');
    let fullText = '';
    contentElements.forEach(el => {
        fullText += el.textContent.trim() + '\n';
    });
    return fullText.trim();
}

// Extract the tweet ID
function extractTweetId(tweet) {
    // Try to extract the tweet ID from the element attribute or URL
    const links = tweet.querySelectorAll('a');
    for (const link of links) {
        const href = link.getAttribute('href');
        if (href && href.includes('/status/')) {
            const match = href.match(/\/status\/(\d+)/);
            if (match && match[1]) return match[1];
        }
    }

    // If it cannot be obtained, return the timestamp as the temporary ID
    return Date.now().toString(); 
}

// Analyze the content of the tweets to obtain relevant occupations
async function analyzeTweetContent(content) {
    try {
        console.log('发送到OpenAI的内容:', content);
        
        // Obtain the user's Twitter profile description
        const { authToken, user } = await chrome.storage.local.get(['authToken', 'user']);
        
        // If you are not logged in, do not send a request and directly prompt you to log in
        if (!authToken) {
            showLoginPrompt();
            throw new Error('User not authenticated. Please login.');
        }

        const twitterDescription = user?.twitterProfile?.description || '';
        
        const response = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/analyzeTweet', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                content: content,
                twitterDescription: twitterDescription
            }),
        });
        
        if (response.status === 401) {
            // Authentication failed. The user was prompted to log in and an error was thrown
            await chrome.storage.local.remove(['authToken', 'user']);
            showLoginPrompt();
            throw new Error('Authentication failed. Please login again.');
        }

        if (response.status === 429) {
            throw new Error('Daily request limit exceeded. Please try again later.');
        }
        
        if (!response.ok) {
            throw new Error(`Server response error: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('OpenAI分析结果:', data);
        
        // Return an object containing "profession", "topic" and "keywords"
        return {
            profession: data.profession,
            topic: data.topic,
            keywords: data.keywords,
            llmGenDescription: data.llmGenDescription,
            twitterProfileDescription: data.twitterProfileDescription
        };
    } catch (error) {
        console.error('Error analyzing tweet content:', error);
        // If it is an authentication error, it will not fall back to the default issue because showLoginPrompt() has already handled it
        if (error.message.includes('authenticated') || error.message.includes('Authentication failed')) {
        //Re-throw the authentication error to prevent subsequent fallback logic
          throw error; 
        }
        // Other errors. Roll back to the default issue
        return {
            profession: 'professional',
            topic: 'this',
            keywords: [],
            llmGenDescription: '',
            twitterProfileDescription: "(The user's profile is empty, so this description is based solely on public activity.)"
        };
    }
}

// New function: Extract the metadata of tweets
function extractTweetMetadata(tweet) {
    // Initialize the default value
    const metadata = {
        author: "",
        authorId: "",
        replyCount: 0,
        repostCount: 0,
        likesCount: 0,
        views: 0,
        url: ""
    };
    
    try {
        // Extract the author's information
        const authorElement = tweet.querySelector('[data-testid="User-Name"]');
        if (authorElement) {
            const authorNameElement = authorElement.querySelector('a span');
            if (authorNameElement) {
                metadata.author = authorNameElement.textContent.trim();
            }
            
            // Extract the author ID
            const authorLink = authorElement.querySelector('a[href*="/"]');
            if (authorLink) {
                const href = authorLink.getAttribute('href');
                if (href) {
                    const match = href.match(/\/([^\/]+)/);
                    if (match && match[1] && match[1] !== 'status') {
                        metadata.authorId = match[1];
                    }
                }
            }
        }
        
        // Extract interactive data

        // Number of replies
        const replyElement = tweet.querySelector('[data-testid="reply"]');
        if (replyElement) {
            const countSpan = replyElement.closest('div').querySelector('span[data-testid="app-text-transition-container"] span');
            if (countSpan) {
                metadata.replyCount = parseStatNumber(countSpan.textContent.trim());
            }
        }
        
        // Retweet
        const retweetElement = tweet.querySelector('[data-testid="retweet"]');
        if (retweetElement) {
            const countSpan = retweetElement.closest('div').querySelector('span[data-testid="app-text-transition-container"] span');
            if (countSpan) {
                metadata.repostCount = parseStatNumber(countSpan.textContent.trim());
            }
        }
        
        // likes
        const likeElement = tweet.querySelector('[data-testid="like"]');
        if (likeElement) {
            const countSpan = likeElement.closest('div').querySelector('span[data-testid="app-text-transition-container"] span');
            if (countSpan) {
                metadata.likesCount = parseStatNumber(countSpan.textContent.trim());
            }
        }
        
        // views
        metadata.views = extractViewCount(tweet);
        
        // Extract the tweet URL
        const statusLinks = tweet.querySelectorAll('a[href*="/status/"]:not([href*="/photo/"])');
        for (const link of statusLinks) {
            const href = link.getAttribute('href');
            if (href && /^\/[^/]+\/status\/\d+$/.test(href)) {
                metadata.url = `https://twitter.com${href}`;
                break;
            }
        }
        
    } catch (error) {
        console.error('An error occurred when extracting the tweet metadata:', error);
    }
    
    return metadata;
}

// Analyze statistical figures (handle abbreviations such as K and M)
function parseStatNumber(text) {
    if (!text) return 0;
    text = text.trim().toLowerCase();
    
    if (text.endsWith('k')) {
        return parseFloat(text.slice(0, -1)) * 1000;
    } else if (text.endsWith('m')) {
        return parseFloat(text.slice(0, -1)) * 1000000;
    } else {
        return parseInt(text.replace(/[^\d]/g, '')) || 0;
    }
}

//  injecting the star rating style 
const starStyle = document.createElement('style');
starStyle.textContent = `
  .star-rating {
    position: relative;
    display: inline-block;
    font-size: 16px;    
    color: #ccc;        
    line-height: 1;
  }
  .star-rating-top {
    color: #fc0;        
    position: absolute;
    top: 0; left: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  .star-rating-bottom {
    white-space: nowrap;
  }
`;
document.head.appendChild(starStyle);
 

// Display the statistics below the tweet
// Use pluginWrapper to wrap all plugin elements
function displayStatsUnderTweet(tweet, NewsStatus, tweets, currentIndex) {
    const tweetContent = extractTweetContent(tweet);

    analyzeAllTweets(tweetContent)
        .then(result => {
            console.log('Data on the current tweet：', result);

            // Find and empty the existing container of evaluation buttons
            const existingContainer = tweet.querySelector('.news-evaluation-buttons');
            if (!existingContainer) return;
            existingContainer.innerHTML = '';
            existingContainer.style.textAlign = 'center';

            // Create a container to wrap the plugin content to prevent bubbling
            const pluginWrapper = document.createElement('div');
            pluginWrapper.className = 'plugin-wrapper';
            pluginWrapper.style.pointerEvents = 'auto';
            pluginWrapper.addEventListener('click', e => e.stopPropagation());

            //Add the "back to vote" button
            const voteButton = document.createElement('button');
            voteButton.innerText = 'Back to vote';
            voteButton.className = 'custom-btn';
            voteButton.style.backgroundColor = '#3498db';
            voteButton.style.margin = '6px';
            voteButton.onclick = async () => {
                const tweetId = extractTweetId(tweet);
                const userId = await getCurrentUserId();
                const canVote = checkVoteFrequency(tweetId, userId);
                if (!canVote.allowed) {
                    alert(`Please wait ${canVote.remainingSeconds} seconds before voting`);
                    return;
                }
                handleVote(existingContainer, tweet, tweets, currentIndex);
            };

            // Add the "refresh result" button 
            const refreshResultButton = document.createElement('button');
            refreshResultButton.innerText = 'Refresh Result';
            refreshResultButton.className = 'custom-btn';
            refreshResultButton.style.backgroundColor = '#95a5a6';
            refreshResultButton.style.margin = '6px';
            refreshResultButton.onclick = () => displayStatsUnderTweet(tweet, NewsStatus, tweets, currentIndex);

            // Add prompt icon
            const refreshTooltip = document.createElement('span');
            refreshTooltip.className = 'tooltip-icon';
            refreshTooltip.setAttribute('title', 'Voting error? Please vote again/refresh the interface to get the latest results');
            refreshTooltip.innerText = '\u2753';
            refreshTooltip.style.display = 'inline-flex';
            refreshTooltip.style.alignItems = 'center';
            refreshTooltip.style.justifyContent = 'center';
            refreshTooltip.style.height = '40px'; 
            refreshTooltip.style.lineHeight = '1';
            refreshTooltip.style.fontSize = '18px'; 
            refreshTooltip.style.margin = '6px';
            refreshTooltip.style.cursor = 'pointer';

            pluginWrapper.appendChild(voteButton);
            pluginWrapper.appendChild(refreshResultButton);
            pluginWrapper.appendChild(refreshTooltip);

            // Display the top 3 voting users
            const theme = getTwitterThemeMode();
            const userVotes = result.rawVotes || [];
            const sortedByScore = userVotes.sort((a, b) => (b.userCredibilityScore || 0) - (a.userCredibilityScore || 0));
            const top3 = sortedByScore.slice(0, 3);

            const topVoterBlock = document.createElement('div');
            topVoterBlock.style.cssText = 'margin-top: 10px; font-size: 14px;';
            topVoterBlock.innerHTML = `<b>Top 3 Voters:</b><br>` +
                top3.map(user => {
                    const score = user.userCredibilityScore || 0;
                    const status = user.newsStatus || '-';
                    const displayStatus = status === 'Not-Fake' ? 'True' : status === 'Neutral' ? 'Not sure' : status;
                    const username = user.username || user.userId || 'unknown';

                    const maxScore = 100;
                    const starCount = 5;
                    const fillPercent = Math.min(score, maxScore) / maxScore * 100;
                    const stars = '★'.repeat(starCount);
                    const starHtml = `
                        <span class="star-rating">
                            <span class="star-rating-top" style="width: ${fillPercent}%">${stars}</span>
                            <span class="star-rating-bottom">${stars}</span>
                        </span>`;

                    return `
                        <div style="display: flex; align-items: center; gap: 6px;">
                          <span style="min-width: 100px;">
                            🧑 <a href="#" class="detail-link"
                              data-username="${username}"
                              data-llmdesc="${user.llmGenDescription || ''}"
                              style="color:#3498db; text-decoration:none; cursor:pointer;">
                              ${username}
                            </a>
                          </span>
                          <span style="min-width: 60px;">- Score</span>
                          <span>${starHtml}</span>
                          <span>- <i>${displayStatus}</i></span>
                        </div>
                    `;
                }).join('<br>');

            pluginWrapper.appendChild(topVoterBlock);

            // Add the logic of clicking to expand user details
            topVoterBlock.querySelectorAll('.detail-link').forEach(link => {
                link.addEventListener('click', async e => {
                    e.preventDefault();
                    const username = link.dataset.username;
                    const llmDesc = link.dataset.llmdesc;
                    const description = await fetchUserDescription(username);
                    showUserDetail(username, description.twitterProfileDescription, description.personaDescription, llmDesc);
                });
            });

            //Render the user distribution chart area
            const statsDisplay = document.createElement('div');
            statsDisplay.className = 'tweet-stats-display';
            statsDisplay.classList.add(`theme-${theme}`);
            pluginWrapper.appendChild(statsDisplay);

            // Insert the plug-in container into the original container
            existingContainer.appendChild(pluginWrapper);

            // Call the chart rendering function
            renderUserSplitCharts({ rawVotes: result.rawVotes }, tweet, theme);
        })
        .catch(error => {
            console.error('Error fetching tweet-specific stats:', error.message, error.stack);
        });
}



async function getCurrentUserId() {
    const { authToken } = await chrome.storage.local.get('authToken');
    if (!authToken) return 'anonymous';
    return authToken.split('.')[0]; 
}
// Check the voting frequency
function checkVoteFrequency(tweetId, userId) {
    // Initialize the data structure
    if (!voteCountPerTweet[tweetId]) voteCountPerTweet[tweetId] = {};
    if (!lastVoteTimestamps[tweetId]) lastVoteTimestamps[tweetId] = {};
    
    const userVoteCount = voteCountPerTweet[tweetId][userId] || 0;
    const lastVoteTime = lastVoteTimestamps[tweetId][userId] || 0;
    
    // no limit for the first 2 vote
    if (userVoteCount < 2) {
        return { allowed: true };
    }
    const currentTime = Date.now();
    const elapsedSeconds = Math.floor((currentTime - lastVoteTime) / 1000);
    const cooldownSeconds = 30;
    
    if (elapsedSeconds < cooldownSeconds) {
        return {
            allowed: false,
            remainingSeconds: cooldownSeconds - elapsedSeconds
        };
    }
    
    return { allowed: true };
}

function updateVoteRecords(tweetId, userId) {
    if (!voteCountPerTweet[tweetId]) voteCountPerTweet[tweetId] = {};
    if (!lastVoteTimestamps[tweetId]) lastVoteTimestamps[tweetId] = {};
    
    voteCountPerTweet[tweetId][userId] = (voteCountPerTweet[tweetId][userId] || 0) + 1;
    lastVoteTimestamps[tweetId][userId] = Date.now();
}

function moveToNextTweet(tweets, currentIndex) {
    const currentTweet = tweets[currentIndex];
    const allContainers = currentTweet.querySelectorAll('.news-evaluation-buttons');
    allContainers.forEach(container => container.remove());

    const nextIndex = currentIndex + 1;
    if (nextIndex < tweets.length) {
        addNewsEvaluationButtons();
    }
}

async function analyzeTweets(filterTweetId = null) {
    try {
      // 1. Obtain all the back-end data
      const response = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/twitterData');
      const tweets = await response.json();
  
      // 2. conduct a preliminary screening based on the filterTweetId
      let filteredTweets = filterTweetId
        ? tweets.filter(tweet => tweet.twitterId === filterTweetId)
        : tweets;
  
      // 3. Deduplication: For the same username and twitterId, only the one with the latest time is retained
      const uniqueMap = {};
      filteredTweets.forEach(tweet => {
        const key = `${tweet.username}_${tweet.twitterId}`;
        // If it has not been saved yet, or the current one is newer than the one that has been saved, it will be overwritten
        if (!uniqueMap[key] || new Date(uniqueMap[key].time) < new Date(tweet.time)) {
          uniqueMap[key] = tweet;
        }
      });
      // Take out the values in the map and reassign them to filteredTweets
      filteredTweets = Object.values(uniqueMap);
  
      // 4. Statistics
      const statisticsResult = {
        newsStatus: { Fake: 0, 'Not-Fake': 0, Neutral: 0 },
        whoAreYou: {
          Fake: { true: 0, false: 0 },
          'Not-Fake': { true: 0, false: 0 },
          Neutral: { true: 0, false: 0 }
        }
      };
  
      filteredTweets.forEach(tweet => {
        const status = tweet.newsStatus;
        statisticsResult.newsStatus[status]++;
        const isPro = tweet.areYouPro === true || tweet.areYouPro === 'yes';
        statisticsResult.whoAreYou[status][isPro]++;
      });
  
      return {
        totalTweets: filteredTweets.length,
        newsStatusDistribution: statisticsResult.newsStatus,
        expertDistribution: statisticsResult.whoAreYou,
        rawVotes: filteredTweets
      };
  
    } catch (error) {
      console.error('Error fetching or processing data:', error);
      throw error;
    }
  }
  

async function analyzeAllTweets(filterTweetContent = null) {
    try {
        const response = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/twitterData');
        const tweets = await response.json();

        const normalizeText = str =>
            str?.toLowerCase()
                .replace(/[\n\r]+/g, ' ')
                .replace(/[^\w\s]/g, '')
                .replace(/\s+/g, ' ')
                .trim();

        const normalizedCurrent = normalizeText(filterTweetContent);

        const similarTweets = tweets.filter(tweet => {
            const normalizedHistory = normalizeText(tweet.twitterContext || '');
            const score = tokenSimilarity(normalizedCurrent, normalizedHistory);
            return score >= 0.9;
        });

        const latestByUser = {};
        similarTweets.forEach(tweet => {
            const userId = tweet.username || tweet.userId || 'unknown';
            if (!latestByUser[userId] || new Date(tweet.time) > new Date(latestByUser[userId].time)) {
                latestByUser[userId] = tweet;
            }
        });

        const filteredTweets = Object.values(latestByUser);
        const usernames = filteredTweets.map(t => t.username).filter(Boolean);

        if (usernames.length === 0) {
            return {
                totalTweets: 0,
                expertDistribution: {},
                rawVotes: []
            };
        }

        const userInfoRes = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/userBatchInfo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usernames })
        });

        const userInfoList = await userInfoRes.json();
        const userInfoMap = {};
        userInfoList.forEach(user => {
            userInfoMap[user.username] = user;
        });

        const professionMap = {};

        // profession: { Fake: x, Not-Fake: y, Neutral: z }
        const professionStatusMatrix = {};  


        filteredTweets.forEach(tweet => {
            const uname = tweet.username;
            const user = userInfoMap[uname];
            if (!user) return;

            const { profession, credibilityScore } = user;
            const status = tweet.newsStatus;

            if (!professionMap[profession]) {
                professionMap[profession] = {
                    count: 0,
                    totalScore: 0,
                    statusCount: { Fake: 0, 'Not-Fake': 0, Neutral: 0 }
                };

            if (!professionStatusMatrix[profession]) {
                professionStatusMatrix[profession] = { Fake: 0, 'Not-Fake': 0, Neutral: 0 };
            }
            professionStatusMatrix[profession][status]++;

            }

            const entry = professionMap[profession];
            entry.count++;
            entry.totalScore += credibilityScore;
            entry.statusCount[status]++;
        });

        const topProfessions = Object.entries(professionMap)
            .map(([profession, data]) => ({
                profession,
                avgScore: data.totalScore / data.count,
                statusCount: data.statusCount
            }))
            .sort((a, b) => b.avgScore - a.avgScore)
            .slice(0, 3);

        const topDist = {};
        const avgScoreMap = {};
        topProfessions.forEach(entry => {
            topDist[entry.profession] = entry.statusCount;
            avgScoreMap[entry.profession] = entry.avgScore;
        });

        return {
            totalTweets: filteredTweets.length,
            expertDistribution: topDist,
            rawVotes: filteredTweets,
            avgScoreMap,
            professionStatusMatrix
        };

    } catch (error) {
        console.error('❌ analyzeAllTweets error:', error);
        return {
            totalTweets: 0,
            expertDistribution: {},
            rawVotes: []
        };
    }
}






//Future improvement direction: Filter all similar texts
function strongTextMatch(a, b) {
    //Standardized processing
    a = a.toLowerCase().replace(/\s+/g, ' ').trim();
    b = b.toLowerCase().replace(/\s+/g, ' ').trim();

    // if the content length equal
    if (a === b) return true;

    // Using token jaccard similarity
    const score = tokenSimilarity(a, b);
    if (score >= 0.9) return true;

    // Additional judgment inclusion rate (the proportion of longer text containing shorter text)
    const shorter = a.length < b.length ? a : b;
    const longer = a.length >= b.length ? a : b;
    if (shorter.length >= 20 && longer.includes(shorter) && shorter.length / longer.length >= 0.7) {
        return true;
    }

    return false;
}

//Be used in conjunction with strongTextMatch to determine the similarity of text
function tokenSimilarity(str1, str2) {
    const tokenize = str =>
        new Set(str.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/));

    const set1 = tokenize(str1);
    const set2 = tokenize(str2);

    const intersection = new Set([...set1].filter(word => set2.has(word)));
    const union = new Set([...set1, ...set2]);

    return intersection.size / union.size;
}



// Initialize the statistical data
async function initializeStatistics() {
    try {
        const result = await analyzeTweets();
        console.log('Statistics obtained from MongoDB:', result);
        
        // Update the global statistical objects
        statistics.newsStatus = result.newsStatusDistribution;
        statistics.whoAreYou = result.expertDistribution;
        
        console.log('The initialized statistical data:', statistics);
    } catch (error) {
        console.error('The initialization statistics failed:', error);
    }
}

// The initialization function is called when the page is loaded
initializeStatistics();

const observer = new MutationObserver(addNewsEvaluationButtons);
observer.observe(document.body, { childList: true, subtree: true });

// Initially add the evaluation button
addNewsEvaluationButtons();


//visual render chart  
function renderUserSplitCharts(result, tweetElement, theme) {
  const rawVotes = result.rawVotes || [];

  const scoreBins = [
    [0, 10], [10, 20], [20, 30], [30, 40], [40, 50],
    [50, 60], [60, 70], [70, 80], [80, 90], [90, 100]
  ];
  const binLabels = scoreBins.map(([low, high]) => `${low}-${high}`);
  const statusLabels = ['Fake', 'Not-Fake', 'Neutral'];

  const baseColors = {
    'Fake': [
      "#ffd6d6", "#ffb3b3", "#ff9999", "#ff8080", "#ff6666",
      "#ff4d4d", "#ff1a1a", "#e60000", "#990000", "#4d0000"
    ],
    'Not-Fake': [
      "#d6ffd6", "#b3ffb3", "#99ff99", "#80ff80", "#66ff66",
      "#4dff4d", "#1aff1a", "#00e600", "#009900", "#004d00"
    ],
    'Neutral': [
      "#d6e6ff", "#b3ccff", "#99b3ff", "#8099ff", "#6680ff",
      "#4d66ff", "#1a33ff", "#001ae6", "#000099", "#00004d"
    ]
  };

  const binCounts = {};
  const totals = { 'Fake': 0, 'Not-Fake': 0, 'Neutral': 0 };

  for (const status of statusLabels) {
    binCounts[status] = {};
    for (const label of binLabels) binCounts[status][label] = 0;
  }

  for (const vote of rawVotes) {
    const { userCredibilityScore, newsStatus } = vote;
    if (typeof userCredibilityScore !== 'number' || !statusLabels.includes(newsStatus)) continue;
    const binIndex = scoreBins.findIndex(([low, high]) => userCredibilityScore >= low && userCredibilityScore < high);
    if (binIndex >= 0) {
      const label = binLabels[binIndex];
      binCounts[newsStatus][label]++;
      totals[newsStatus]++;
    }
  }

  const datasets = [];

  for (let binIndex = binLabels.length - 1; binIndex >= 0; binIndex--) {
    const binLabel = binLabels[binIndex];
    const data = statusLabels.map(status => binCounts[status][binLabel]);
    const backgroundColors = statusLabels.map(status => baseColors[status][binIndex]);

    datasets.push({
      label: binLabel,
      data: data,
      backgroundColor: backgroundColors,
      borderWidth: 0,
      barThickness: 16
    });
  }

  const chartContainer = document.createElement('div');
  chartContainer.className = 'tweet-chart-container';
  chartContainer.style.marginTop = '12px';
  chartContainer.style.position = 'relative';

  const chartCanvas = document.createElement('canvas');
  chartCanvas.width = 500;
  chartCanvas.height = 250;
  chartContainer.appendChild(chartCanvas);

  const statsBlock = tweetElement.querySelector('.tweet-stats-display');
  if (statsBlock) {
    statsBlock.appendChild(chartContainer);
  } else {
    tweetElement.appendChild(chartContainer);
  }

    const detailButton = document.createElement('button');
    detailButton.className = 'custom-btn detail-chart-button';
    detailButton.style.display = 'flex';
    detailButton.style.alignItems = 'center';
    detailButton.style.gap = '6px';

    const icon = document.createElement('img');
    icon.src = 'https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/svgs/solid/list.svg';
    icon.alt = 'Detail';
    icon.style.width = '16px';
    icon.style.height = '16px';
    const text = document.createElement('span');
    text.innerText = 'Detail';
    detailButton.appendChild(icon);
    detailButton.appendChild(text);

  detailButton.onclick = () => {
    const tweetContent = extractTweetContent(tweetElement);
    showDetail(result, theme, tweetContent);
  };
  chartContainer.appendChild(detailButton);

  const fontColor = (theme === 'dim' || theme === 'dark') ? '#ffffff' : '#000000';

  new Chart(chartCanvas.getContext('2d'), {
    type: 'bar',
    data: {
  labels: statusLabels.map(label =>
    label === 'Neutral' ? 'NotSure' :
    label === 'Not-Fake' ? 'True' :
    label
  ),
      datasets: datasets
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          position: 'nearest',
          yAlign: 'bottom',
          xAlign: 'center',
          caretPadding: 6,
          padding: 8,
          callbacks: {
            label: function(ctx) {
              const value = ctx.raw;
              const allValuesForStatus = ctx.chart.data.datasets.map(ds => ds.data[ctx.dataIndex]);
              const total = allValuesForStatus.reduce((a, b) => a + b, 0) || 1;
              const percent = Math.round((value / total) * 100);
              return `${value} Voters with ${percent}% of Voters in the ${ctx.dataset.label} credibility level`;
            }, title: () => ''
          }
        }
      },
      scales: {
        x: {
          stacked: true,
          ticks: { color: fontColor },
          grid: { color: '#aaa' }
        },
        y: {
          stacked: true,
          ticks: { color: fontColor },
          grid: { display: false }
        }
      }
    }
  });
}




// get twitter background mode
function getTwitterThemeMode() {
    const html = document.querySelector('html');
    const mode = html?.getAttribute('data-color-mode');

    const bg = getComputedStyle(document.body).backgroundColor;
    if (mode) return mode;
    if (bg === 'rgb(0, 0, 0)') return 'dim';
    if (bg === 'rgb(21, 32, 43)') return 'dark';
    return 'light';
}

//detail button for future extensions
function showDetail(result, theme, tweetContent) {

  const fontColor = (theme === 'dim' || theme === 'dark') ? '#ffffff' : '#000000';
  const backgroundColor = (theme === 'dim' || theme === 'dark') ? '#1e1e1e' : '#ffffff';
  const gridColor = (theme === 'dim' || theme === 'dark') ? '#666' : '#ccc';

  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed;
    top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    background: ${backgroundColor};
    color: ${fontColor};
    border: 2px solid #444;
    border-radius: 8px;
    z-index: 99999;
    padding: 20px;
    width: 720px;
    box-shadow: 0 0 15px rgba(0,0,0,0.4);
    max-width: 90%;
    max-height: 80vh;       
    overflow-y: auto;      
  `;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = '×';
  closeBtn.style.cssText = `
    position: absolute;
    top: 8px; right: 12px;
    font-size: 18px;
    background: none;
    border: none;
    color: ${fontColor};
    cursor: pointer;
  `;
  closeBtn.onclick = () => modal.remove();
  modal.appendChild(closeBtn);

  const canvas = document.createElement('canvas');
  canvas.height = 250;
  canvas.style.display = 'block';
  canvas.style.margin = '0 auto';
  modal.appendChild(canvas);

  const topVoterBlock = document.createElement('div');
  topVoterBlock.style.cssText = 'margin-top: 12px; font-size: 14px;';
  modal.appendChild(topVoterBlock);

  const exportBtn = document.createElement('button');
  exportBtn.className = 'custom-btn';
  exportBtn.style.display = 'flex';
  exportBtn.style.alignItems = 'center';
  exportBtn.style.gap = '6px';

  const exportIcon = document.createElement('img');
  exportIcon.src = 'https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/svgs/solid/download.svg';
  exportIcon.alt = 'Export';
  exportIcon.style.width = '16px';
  exportIcon.style.height = '16px';
  const exportText = document.createElement('span');
  exportText.innerText = 'Export Chart';
  exportBtn.appendChild(exportIcon);
  exportBtn.appendChild(exportText);

  exportBtn.style.cssText = `
    margin: 20px auto 0;
    background-color: #f39c12;
    color: white;
    padding: 8px 24px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 160px;
    white-space: nowrap;
  `;
  exportBtn.onclick = () => {
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'detail_chart.png';
    link.click();
  };
  modal.insertBefore(exportBtn, topVoterBlock);

  document.body.appendChild(modal);

  analyzeAllTweets(tweetContent).then(result => {
    const rawVotes = result.rawVotes || [];
    const professionByStatus = {
      'Fake': {},
      'Not-Fake': {},
      'Neutral': {}
    };

    for (const vote of rawVotes) {
      const status = vote.newsStatus;
      const profession = vote.profession || 'Unknown';

      if (!professionByStatus[status][profession]) {
        professionByStatus[status][profession] = 0;
      }
      professionByStatus[status][profession]++;
    }
    let fakeCount = 0, notFakeCount = 0, neutralCount = 0;
    for (const vote of rawVotes) {
      if (vote.newsStatus === 'Fake') fakeCount++;
      else if (vote.newsStatus === 'Not-Fake') notFakeCount++;
      else if (vote.newsStatus === 'Neutral') neutralCount++;
    }

    const scoreBins = [
      [0, 10], [10, 20], [20, 30], [30, 40], [40, 50],
      [50, 60], [60, 70], [70, 80], [80, 90], [90, 100]
    ];
    const binLabels = scoreBins.map(([low, high]) => `${low}-${high}`);
    const statusLabels = ['Fake', 'Not-Fake', 'Neutral'];

    const baseColors = {
      'Fake': [
        "#ffd6d6", "#ffb3b3", "#ff9999", "#ff8080", "#ff6666",
        "#ff4d4d", "#ff1a1a", "#e60000", "#990000", "#4d0000"
      ].reverse(),
      'Not-Fake': [
        "#d6ffd6", "#b3ffb3", "#99ff99", "#80ff80", "#66ff66",
        "#4dff4d", "#1aff1a", "#00e600", "#009900", "#004d00"
      ].reverse(),
      'Neutral': [
        "#d6e6ff", "#b3ccff", "#99b3ff", "#8099ff", "#6680ff",
        "#4d66ff", "#1a33ff", "#001ae6", "#000099", "#00004d"
      ].reverse()
    };

    const binCounts = {};
    const totals = { 'Fake': 0, 'Not-Fake': 0, 'Neutral': 0 };

    for (const status of statusLabels) {
      binCounts[status] = {};
      for (const label of binLabels) binCounts[status][label] = 0;
    }

    for (const vote of rawVotes) {
      const { userCredibilityScore, newsStatus } = vote;
      if (typeof userCredibilityScore !== 'number' || !statusLabels.includes(newsStatus)) continue;
      const binIndex = scoreBins.findIndex(([low, high]) => userCredibilityScore >= low && userCredibilityScore < high);
      if (binIndex >= 0) {
        const label = binLabels[binIndex];
        binCounts[newsStatus][label]++;
        totals[newsStatus]++;
      }
    }

    const datasets = [];

    for (let binIndex = 0; binIndex < binLabels.length; binIndex++) {
      const binLabel = binLabels[binIndex];
      const data = statusLabels.map(status => binCounts[status][binLabel]);
      const backgroundColors = statusLabels.map(status => baseColors[status][binIndex]);

      datasets.push({
        label: binLabel,
        data: data,
        backgroundColor: backgroundColors,
        borderWidth: 0,
        barThickness: 16
      });
    }

    const fontColor = (theme === 'dim' || theme === 'dark') ? '#ffffff' : '#000000';


    new Chart(canvas.getContext('2d'), {
      type: 'pie',
      data: {
        labels: ['Fake', 'True', 'NotSure'],
        datasets: [{
          data: [fakeCount, notFakeCount, neutralCount],
          backgroundColor: ['#e74c3c', '#2ecc71', '#3498db'],
          borderColor: '#ffffff',
          borderWidth: 2
        }]
      },
      options: {
        responsive: false,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: fontColor,
              font: { size: 14 }
            }
          },
          tooltip: {
            callbacks: {
              title: () => '',
              label: function(ctx) {
                const value = ctx.raw;
                const status = ctx.label === 'NotSure' ? 'Neutral' :
                  ctx.label === 'True' ? 'Non-Fake' :
                  ctx.label;
                const total = fakeCount + notFakeCount + neutralCount;
                const percent = Math.round((value / total) * 100);
                const lines = [`${value} votes (${percent}%)`];
                const professionList = professionByStatus[status];
                if (professionList) {
                  const sorted = Object.entries(professionList).sort((a, b) => b[1] - a[1]);
                  sorted.forEach(([prof, count]) => {
                    lines.push(`${prof}: ${count}`);
                  });
                }

                return lines;
              }
            }
          }

        }
      }
    });



        // Update the Top 3 area
        const userVotes = result.rawVotes || [];
        const sortedByScore = [...userVotes].sort((a, b) => (b.userCredibilityScore || 0) - (a.userCredibilityScore || 0));
        const top3 = sortedByScore.slice(0, 3);

        topVoterBlock.innerHTML = `<b style="color: ${theme === 'light' ? '#111' : '#fff'}">Profession Distribution</b><br>` +
        top3.map(user => {
            const score       = user.userCredibilityScore || 0;
            const status      = user.newsStatus || '-';
            const displayStatus = status === 'Not-Fake' ? 'True' : status === 'Neutral' ? 'Not sure' : status;

            const username    = user.username || user.userId || 'unknown';
            // Retrieve the stored LLM description and Twitter profile description
            const description = user.llmGenDescription || 'No description available';
            const twitterProfileDescription = user.twitterProfileDescription || '(The user\'s profile is empty, so this description is based solely on public activity.)';

            return `
                <span style="display: inline-block; width: 50px;">
                  🧑 <b>${username}</b>
                </span>
                <span style="display: inline-block; width: 60px; text-align: left;">
                  - Score:
                </span>
                <span>${score}</span>
                <span> — <i>${displayStatus}</i></span>
                <div style="margin-left:12px;color:#666;">${twitterProfileDescription}</div>
                <div style="margin-left:12px;color:#666;">${description}</div>
                          `;
        }).join('<br>');

        topVoterBlock.querySelectorAll('.detail-btn').forEach(button => {
            button.addEventListener('click', async () => {
                const username = button.getAttribute('data-username');
                const description = fetchUserDescription(username);
                console.log("获取用户名:",description)
                showUserDetail(username, description.personaDescription, description.llmGenDescription, description.twitterProfileDescription);
            });
        });
        // Count the number of fake/not fake/neutral people in each profession
        const professionStatusMap = {};

        for (const vote of rawVotes) {
            const prof = vote.profession || 'Unknown';
            const status = vote.newsStatus || 'Unknown';

            if (!professionStatusMap[prof]) {
                professionStatusMap[prof] = {
                    total: 0,
                    Fake: 0,
                    'Not-Fake': 0,
                    Neutral: 0
                };
            }

            professionStatusMap[prof].total++;
            professionStatusMap[prof][status]++;
        }

        // Create display text
        const professionStats = Object.entries(professionStatusMap)
            .sort((a, b) => b[1].total - a[1].total)
            .map(([prof, data]) =>
                `${prof}: ${data.total} users, fake: ${data.Fake}, not fake: ${data['Not-Fake']}, neutral: ${data.Neutral}`
            )
            .join('<br>');

        const titleColor = (theme === 'light') ? '#111' : '#fff';
        const lineColor = (theme === 'light') ? '#111' : '#fff';

        const professionBlock = document.createElement('div');
        professionBlock.style.cssText = 'margin-top: 16px; font-size: 13px;';

      professionBlock.innerHTML = `
        <b style="color: ${titleColor}; text-align: center; display: block;">Profession Distribution</b>
        <div style="display: flex; justify-content: center;">
          <table style="
            border-collapse: collapse;
            font-size: 14px;
            font-family: 'Arial', sans-serif;
            margin-top: 10px;
            width: 90%;
            text-align: center;
            background-color: #f0f0f0;
            border: 1px solid #bbb;
            border-radius: 8px;
            overflow: hidden;
            color: #000000;
          ">
            <thead>
              <tr style="background-color: #dcdcdc; color: #000000;">
                <th style="padding: 8px; color: #000000;">Profession</th>
                <th style="padding: 8px; color: #000000;">Total Users</th>
                <th style="padding: 8px; color: #000000;">Fake</th>
                <th style="padding: 8px; color: #000000;">True</th>
                <th style="padding: 8px; color: #000000;">Not sure</th>
              </tr>
            </thead>
            <tbody>
              ${
                Object.entries(professionStatusMap)
                  .sort((a, b) => b[1].total - a[1].total)
                  .map(([prof, data]) => `
                    <tr style="border-top: 1px solid #ccc; color: #000000;">
                      <td style="padding: 6px; color: #000000;">${prof}</td>
                      <td style="padding: 6px; color: #000000;">${data.total}</td>
                      <td style="padding: 6px; color: #000000;">${data.Fake}</td>
                      <td style="padding: 6px; color: #000000;">${data['Not-Fake']}</td>
                      <td style="padding: 6px; color: #000000;">${data.Neutral}</td>
                    </tr>
                  `)
                  .join('')
              }
            </tbody>
          </table>
        </div>
      `;




        modal.appendChild(professionBlock);


    }).catch(error => {
        console.error('Error loading chart for detail modal:', error);
        topVoterBlock.innerHTML = `<b>Top 3 Voters:</b><br> Failed to load.`;
    });
}




// Special function for extracting page views
function extractViewCount(tweet) {
    // The initial page view is 0
    let views = 0;
    
    try {
        // Method 1: Search for all span elements containing numbers and filter out the elements that might be page views
        const allSpans = tweet.querySelectorAll('span');
        for (const span of allSpans) {
            const text = span.textContent.trim();
            // Search for the text containing keywords such as "view" and "browse"
            if (/\d+(\.\d+)?[KkMm]?\s*(views|view|浏览|查看|次浏览|impressions)/i.test(text)) {
                const viewMatch = text.match(/(\d+(?:[,.]\d+)?[KkMm]?)/i);
                if (viewMatch && viewMatch[1]) {
                    views = parseStatNumber(viewMatch[1]);
                    console.log('Method 1: Extract page views:', views, 'From the text:', text);
                    break;
                }
            }
        }
        
        // Method 2: Search for elements near a specific icon
        if (views === 0) {
            // Chart ICONS, analysis ICONS, etc
            const analyticsIcon = tweet.querySelector('svg[aria-label*="analytics"], svg[aria-label*="chart"], svg[aria-label*="views"]');
            if (analyticsIcon) {
                // Look for the span element near the icon
                const parentDiv = analyticsIcon.closest('div');
                if (parentDiv) {
                    const nearbySpans = parentDiv.querySelectorAll('span');
                    for (const span of nearbySpans) {
                        const text = span.textContent.trim();
                        if (/\d/.test(text)) { // Text containing numbers
                            views = parseStatNumber(text);
                            console.log('Method 2: Extract page views:', views, 'From text:', text);
                            break;
                        }
                    }
                }
            }
        }
        
        // Method 3: Find the number on the far right of the interaction bar
        if (views === 0) {
            const interactionBar = tweet.querySelector('[role="group"]');
            if (interactionBar) {
                // Obtain all the direct child elements
                const childDivs = Array.from(interactionBar.children);
                // Try to find the element on the far right
                if (childDivs.length > 0) {
                    const rightmostElement = childDivs[childDivs.length - 1];
                    const numberText = rightmostElement.textContent.trim();
                    if (/\d/.test(numberText)) {
                        views = parseStatNumber(numberText);
                        console.log('Method 3: Extract page views:', views, 'From text:', numberText);
                    }
                }
            }
        }
        
        // Method 4: Search for any elements that may contain text related to "browsing"
        if (views === 0) {
            const allElements = tweet.querySelectorAll('*');
            for (const element of allElements) {
                if (element.textContent && /\d+\s*(views|浏览|查看)/i.test(element.textContent)) {
                    const text = element.textContent.trim();
                    const viewMatch = text.match(/(\d+(?:[,.]\d+)?[KkMm]?)\s*(views|浏览|查看)/i);
                    if (viewMatch && viewMatch[1]) {
                        views = parseStatNumber(viewMatch[1]);
                        console.log('Method 4: Extract page views:', views, 'From text:', numberText);
                        break;
                    }
                }
            }
        }
        
        console.log('The final extracted page views:', views);
        return views;
    } catch (error) {
        console.error('An error occurred when extracting page views:', error);
        return 0;
    }
}


// Check whether the user has logged in
let isAuthenticated = false;

// Send authentication check request to background script
chrome.runtime.sendMessage({ action: 'checkAuth' }, (response) => {
  isAuthenticated = response?.authenticated || false;
  
  if (isAuthenticated) {
    // The user has logged in and initialized the plugin function
    initializeStatistics();
    addNewsEvaluationButtons();
  } else {
    // The user is not logged in and a prompt is displayed
    showLoginPrompt();
  }
});

// Display the login prompt
function showLoginPrompt() {
  const tweets = document.querySelectorAll('article');
  tweets.forEach((tweet) => {
    if (tweet.querySelector('.login-prompt')) return;
    const promptContainer = document.createElement('div');
    promptContainer.className = 'login-prompt';
    promptContainer.innerHTML = `
      <p>Please login to use Crowd Wisdom</p>
      <button class="custom-btn auth-btn" id="open-login">Login/Register</button>
    `;
    const actionBar = tweet.querySelector('[role="group"]');
    if (actionBar) {
      actionBar.parentNode.insertBefore(promptContainer, actionBar.nextSibling);
    }
    // Add click events to open popup
    promptContainer.querySelector('#open-login').addEventListener('click', () => {
      chrome.runtime.sendMessage({ action: 'openPopup' });
    });
  });
}

// Add an authentication header when saving tweet data
async function saveTweetToDatabase(isProfessional, newsStatus, tweet, tweets, currentIndex, profession = 'professional', topic = '', keywords = [], llmGenDescription = '', twitterProfileDescription = '') {
    try {
      const buttonContainer = tweet.querySelector('.news-evaluation-buttons');
      if (buttonContainer) {
          buttonContainer.innerHTML = '';
          const loadingText = document.createElement('span');
          loadingText.innerText = 'Saving and analyzing result...';
          loadingText.className = 'loading-text';
          buttonContainer.appendChild(loadingText);
      }
        // 1. Obtain the current authentication status
        let { authToken, user } = await chrome.storage.local.get(['authToken', 'user']);
        if (!authToken) {
            showLoginPrompt();
            return;
        }

        // 2. prepare dataset
        const tweetId = extractTweetId(tweet);
        const tweetContent = extractTweetContent(tweet);
        const tweetData = extractTweetMetadata(tweet);
        
        const data = {
            twitterId: tweetId,
            twitterContext: tweetContent,
            twitterAuthor: tweetData.author || '',
            twitterAuthorId: tweetData.authorId || '',
            twitterReplyCount: tweetData.replyCount || 0,
            twitterRepostCount: tweetData.repostCount || 0,
            twitterLikesCount: tweetData.likesCount || 0, 
            twitterViews: tweetData.views || 0,
            twitterUrl: tweetData.url || '',
            newsStatus: newsStatus,
            areYouPro: isProfessional.toString(),
            llmQuestion: profession,
            topic: topic,
            keywords: keywords,
            llmGenDescription: llmGenDescription,
            twitterProfileDescription: twitterProfileDescription,
            username: user?.username || 'anonymous',
            profession: user?.profession || 'unknown'
        };

        // 3. try to save data
        let response = await fetchWithTokenRefresh(
            'https://web-ext-api-8f9898463580.herokuapp.com/saveTwitterData',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data),
            }
        );

        if (!response.ok) {
            throw new Error(await response.text());
        }

        // 4. refresh dataset locally
        if (llmGenDescription) {
            await chrome.storage.local.set({ 
                user: {
                    ...user,
                    llmGenDescription: llmGenDescription
                }
            });
        }

        // 5. show teh result
        const userId = await getCurrentUserId();
        updateVoteRecords(tweetId, userId);

        displayStatsUnderTweet(tweet, newsStatus, tweets, currentIndex);
      

    } catch (error) {
        console.error('Save the tweet error:', error);
        // Check whether it is an authentication error
        if (error.message.includes('Unauthorized') || error.message.includes('401')) {
            await chrome.storage.local.remove(['authToken', 'user']);
            showLoginPrompt();
        } else {
            alert(`Save failed: ${error.message}`);
        }
    }
}

// The newly added fetchWithTokenRefresh function
async function fetchWithTokenRefresh(url, options) {
    let { authToken } = await chrome.storage.local.get('authToken');
    
    // 1st try
    options.headers = options.headers || {};
    options.headers.Authorization = `Bearer ${authToken}`;
    
    let response = await fetch(url, options);
    
    // If the token expires, try refreshing it
    if (response.status === 401) {
        const refreshResponse = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/refreshToken', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            }
        });
        
        if (refreshResponse.ok) {
            const { token: newToken } = await refreshResponse.json();
            await chrome.storage.local.set({ authToken: newToken });
            
            // Retry the request with the new token
            options.headers.Authorization = `Bearer ${newToken}`;
            response = await fetch(url, options);
        }
    }
    
    return response;
}


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'loginSuccess') {
    document.querySelectorAll('.login-prompt').forEach(el => el.remove());
    chrome.storage.local.remove('loginPromptShown');  
  }
});

async function fetchAndStoreTweet(tweetId) {
  try {
    const { authToken } = await chrome.storage.local.get('authToken');
    if (!authToken) {
      console.log('User not authenticated, skipping tweet fetch');
      return null;
    }

    const response = await fetch('https://web-ext-api-8f9898463580.herokuapp.com/fetchAndStoreTweet', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ tweetId })
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error fetching/storing tweet:', error);
    return null;
  }
}


function showUserDetail(username, personaDescription, llmGenDescription, twitterProfileDescription) {
    // Create the overlay of the modal box
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed;
        top: 0; left: 0;
        width: 100vw; height: 100vh;
        background: rgba(0, 0, 0, 0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
    `;

    // Create a modal box
    const modal = document.createElement('div');
    modal.style.cssText = `
        background: #ffffff;
        padding: 20px;
        border-radius: 12px;
        box-shadow: 0 0 20px rgba(0,0,0,0.3);
        width: 400px;
        max-width: 90%;
        max-height: 80vh;
        overflow-y: auto;
        position: relative;
    `;

    // close button
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = '×';
    closeBtn.style.cssText = `
        position: absolute;
        top: 10px;
        right: 10px;
        width: 30px;
        height: 30px;
        border: none;
        background: #e74c3c;
        color: white;
        border-radius: 50%;
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 0.2s;
    `;
    closeBtn.onmouseover = () => closeBtn.style.backgroundColor = '#c0392b';
    closeBtn.onmouseout = () => closeBtn.style.backgroundColor = '#e74c3c';
    closeBtn.onclick = () => overlay.remove();

    // create content
    const content = document.createElement('div');
    content.style.cssText = `
        margin-top: 10px;
        color: #2c3e50;
    `;
    content.innerHTML = `
        <h3 style="margin: 0 0 20px 0; color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px;">User description: ${username}</h3>
        <div style="margin-bottom: 20px;">
            <p style="margin: 0; line-height: 1.6; color: #34495e;">${personaDescription || 'No description available'}</p>
        </div>
        <div style="margin-bottom: 20px;">
            <p style="margin: 0; line-height: 1.6; color: #34495e;">${llmGenDescription || 'No description available'}</p>
        </div>
        <div style="margin-bottom: 20px;">
            <p style="margin: 0; line-height: 1.6; color: #34495e;">${twitterProfileDescription || '(The user\'s profile is empty, so this description is based solely on public activity.)'}</p>
        </div>
    `;

    // close it by clicking on the overlay
    overlay.onclick = (e) => {
        if (e.target === overlay) {
            overlay.remove();
        }
    };

    modal.appendChild(closeBtn);
    modal.appendChild(content);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
}

// Obtain the user description information
async function fetchUserDescription(username) {
    try {
        // Remove the possible quotation marks
        const cleanUsername = username.replace(/^["']|["']$/g, '');
        const { authToken } = await chrome.storage.local.get('authToken');
        if (!authToken) {
            return {
                personaDescription: 'No description available',
                llmGenDescription: 'No description available',
                twitterProfileDescription: '(The user\'s profile is empty, so this description is based solely on public activity.)'
            };
        }

        const url = `https://web-ext-api-8f9898463580.herokuapp.com/userDetail?username=${encodeURIComponent(cleanUsername)}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            }
        });

        if (response.status === 404) {
            return {
                personaDescription: 'No description available',
                llmGenDescription: 'No description available',
                twitterProfileDescription: '(The user\'s profile is empty, so this description is based solely on public activity.)'
            };
        }

        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }

        const data = await response.json();

        console.log('User details returned by the API:', data);
        return {
            personaDescription: data.personaDescription || 'No description available',
            llmGenDescription: data.llmGenDescription || 'No description available',
            twitterProfileDescription: data.twitterDescription || '(The user\'s profile is empty, so this description is based solely on public activity.)'
        };
    } catch (error) {
        return {
            personaDescription: 'No description available',
            llmGenDescription: 'No description available',
            twitterProfileDescription: '(The user\'s profile is empty, so this description is based solely on public activity.)'
        };
    }
}