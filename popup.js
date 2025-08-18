chrome.storage.local.set({
  authToken: 'f82844a43cfe4d08b9f6bf65d7b5e985',
  user: { username:'test1', email:'19129214291@163.com', twitterUsername:'Meteor20250816' }
});

document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM fully loaded');    
    // DOM element
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const mainContent = document.getElementById('main-content');
    const showRegisterLink = document.getElementById('show-register');
    const showLoginLink = document.getElementById('show-login');
    const loginBtn = document.getElementById('login-btn');
    const registerBtn = document.getElementById('register-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const statusMessage = document.getElementById('status-message');
    const refreshBtn = document.getElementById('refresh-btn');
    const toggleHistoryBtn = document.getElementById('toggle-history-btn');
    const userProfile = document.getElementById('user-profile');
    const togglePersonaBtn = document.getElementById('toggle-persona-btn');
    const userPersona = document.getElementById('user-persona');
    const userGuideBtn = document.getElementById('user-guide-btn');
    const profileBtn = document.getElementById('profile-btn');
    const profileInfo = document.getElementById('profile-info');

    profileBtn.addEventListener('click', async () => {
      if (profileInfo.style.display === 'none') {
        const { user } = await chrome.storage.local.get('user');
        if (user) {
          document.getElementById('profile-username').textContent = user.username || 'Not available';
          document.getElementById('profile-email').textContent = user.email || 'Not available';
          document.getElementById('profile-twitter').textContent = user.twitterUsername || 'Not available';
        }
        profileInfo.style.display = 'block';
        profileBtn.textContent = 'Hide Profile';
      } else {
        profileInfo.style.display = 'none';
        profileBtn.textContent = 'View Profile';
      }
});


    userGuideBtn.addEventListener('click', () => {
      const guideContent = `
        <div class="guide-content">
          <h3>How to Use Powered</h3>
          <p>Welcome to Powered, your Twitter fake news detector! Here's how to use it:</p>
          <ul>
            <h4>1. The three buttons below the tweet</h4>
            <p>From left to right are FAKE, Not-fake,NOT SURE, and a show detail button respectively</p>
            <div class="guide-image-container">
              <img src="${chrome.runtime.getURL('images/guide1.png')}" alt="Voting buttons example" class="guide-image">
              <p class="image-caption">Example of voting buttons</p>
            </div>
            <li>The first three buttons are used for your judgment of the authenticity of the tweet. Choose the one you think </li>
            <li>The "show detail" button is used to display the result. You can choose not to view it</li>
            <h4>1.1 Familiarity with the topic</h4>
            <p>There will be a yes or no question after your voting is over</p>
            <div class="guide-image-container">
              <img src="${chrome.runtime.getURL('images/guide2.png')}" alt="Voting buttons example" class="guide-image">
              <p class="image-caption">Example of generated question</p>
            </div>
            <li>This question will ask if you are familiar with this topic or related content. You just needtochoose based on your knowledge background</li>
          </ul>
          <ul>
            <h4>2. Voting result</h4>
            <p>On this interface, you can see the names and credibility scores of the TOP3 voters, as well as their choices</p>
            <div class="guide-image-container">
              <img src="${chrome.runtime.getURL('images/guide3.png')}" alt="Voting buttons example" class="guide-image">
              <p class="image-caption">Example of top 3 voters</p>
            </div>
            <li>You can click on the usernames of the top3 voters to view more detailed information </li>
            <li>You can hover your mouse over the bar chart to view the credibility rating range and the number of voters</li>
            <li>You can click on "detail" at the very bottom to view more detailed information, suchas which occupations cast their votes</li>
            <h4>2.1 vote again</h4>
            <p>When you think your vote has chosen the wrong option, you can vote again.</p>
            <div class="guide-image-container">
              <img src="${chrome.runtime.getURL('images/guide4.png')}" alt="Voting buttons example" class="guide-image">
              <p class="image-caption">revote button</p>
            </div>
            <li>Attention: More than three re-votes will not be recorded</li>
            <h4>2.2 detail infomation</h4>
            <p>When you view the detailed page of a user, his user description will be displayed, which is based on the user profile of the user. </p>
            <div class="guide-image-container">
              <img src="${chrome.runtime.getURL('images/guide5.png')}" alt="Voting buttons example" class="guide-image">
              <p class="image-caption">detail button</p>
            </div>
            <li>At the same time, the user's persona will be displayed. This is dynamically generated basedon the user's voting content and will be different each time</li>
          </ul>
        </div>
      `;
      
      // Toggle display of guide content
      if (statusMessage.innerHTML.includes('guide-content')) {
        statusMessage.innerHTML = '';
        statusMessage.style.display = 'none';
      } else {
        statusMessage.innerHTML = guideContent;
        statusMessage.className = 'success';
        statusMessage.style.display = 'block';
      }
    });

    // Add this event listener with the others
    togglePersonaBtn.addEventListener('click', async () => {
      if (userPersona.style.display === 'none') {
        await generatePersona();
        userPersona.style.display = 'block';
        togglePersonaBtn.textContent = 'Hide Persona Analysis';
      } else {
        userPersona.style.display = 'none';
        togglePersonaBtn.textContent = 'Show Persona Analysis';
      }
    });

    // Add this new function to generate the persona
    async function generatePersona() {
        const personaContent = document.getElementById('persona-content');
        if (!personaContent) return;

        personaContent.innerHTML = '<div class="loading-text">Analyzing your voting patterns...</div>';
        
        try {
            const { authToken, user } = await chrome.storage.local.get(['authToken', 'user']);
            if (!authToken) {
                personaContent.innerHTML = '<p class="error-text">Please login to view your persona</p>';
                return;
            }

            // Obtain user voting data
            const votesResponse = await fetch('http://localhost:3000/userVotes', {
                headers: { 
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (!votesResponse.ok) throw new Error('Failed to fetch vote history');
            const votes = await votesResponse.json();
            
            // Obtain user information
            const userResponse = await fetch(`http://localhost:3000/user?username=${encodeURIComponent(user.username)}`, {
                headers: { 
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (!userResponse.ok) throw new Error('Failed to fetch user profile');
            const userProfile = await userResponse.json();
            
            // Analyze the voting pattern
            const analysis = await analyzeVotingPatterns(votes, userProfile.profession, authToken);
            
            // Analyze the voting pattern
            const topicsText = analysis.topics?.length > 0
              ? analysis.topics
              .map((topic, index) => `${index + 1}. ${topic}`)
              .join(' ')
              : '';
            
            const personaDescription = `${userProfile.username|| 'username'} is a ${userProfile.profession || 'user'}, `
                                      + `${getVotingTendency(analysis.voteCounts)}. `
                                      + `The most interest topic is [ ${topicsText} ]. `
                                      + `${userProfile.username|| 'username'}'s credibility socre is ${analysis.credibilityScore}, (${getCredibilityDescription(analysis.credibilityScore)}).`;

            // Update the local user data
            const updatedUser = {
                ...userProfile,
                persona: {
                    description: personaDescription,
                    credibilityScore: analysis.credibilityScore,
                    activityLevel: analysis.activityLevel,
                    votingTendency: getVotingTendency(analysis.voteCounts),
                    topTopics: analysis.topics || [],
                    lastUpdated: new Date().toISOString()
                }
            };
            
            // Render the UI first.
            renderPersona(analysis, updatedUser);
            
            // Then save it to the back end
            const updateResponse = await fetch('http://localhost:3000/updatePersona', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify(updatedUser.persona)
            });

            if (!updateResponse.ok) {
                console.warn('Update the personal portrait to the server failure, but the local data has been updated');
            }
            
            // Update the local storage
            await chrome.storage.local.set({ 
                user: updatedUser,
                authToken: authToken 
            });
            
        } catch (error) {
            console.error('Persona generation error:', error);
            personaContent.innerHTML = `
                <p class="error-text">Error generating persona: ${error.message}</p>
                <button class="retry-btn" onclick="location.reload()">Retry</button>
            `;
        }
  }
  // In the analyzeVotingPatterns function, replace the topics analysis part with:
  /**
   * Analyzes voting patterns and extracts topics from vote contexts using LLM.
   * Counts votes by type, calculates credibility score and activity level.
   * 
   * @async
   * @function analyzeVotingPatterns
   * @param {Array} votes - Array of vote objects to analyze
   * @param {string} profession - Voter profession category
   * @param {string} authToken - Authorization token for LLM API
   * @returns {Promise<Object>} Analysis results containing:
   *   - voteCounts {Object} Vote type counts and total
   *   - profession {string} Input profession category
   *   - topics {Array<string>} Top 3 extracted keywords from vote contexts
   *   - credibilityScore {number} Calculated credibility score
   *   - activityLevel {string} Calculated activity level
   */
  async function analyzeVotingPatterns(votes, profession, authToken) {
  // Count votes by type
      const voteCounts = {
        'Fake': 0,
        'Not-Fake': 0,
        'Neutral': 0,
        'Expert': 0,
        'Non-Expert': 0,
        total: votes.length
    };
      votes.forEach(vote => {
        // Count news status votes
        if (vote.newsStatus) {
            voteCounts[vote.newsStatus] = (voteCounts[vote.newsStatus] || 0) + 1;
        }
        
        // Count expert/non-expert votes
        const expertiseKey = vote.areYouPro ? 'Yes' : 'No';
        voteCounts[expertiseKey] = (voteCounts[expertiseKey] || 0) + 1;
    });
      
      const contexts = votes.map(vote => vote.twitterContext || '').join('\n\n');

      // Analyze topics using LLM if there are votes
      let topics = [];
      if (votes.length > 0) {
        try {
          const response = await fetch('http://localhost:3000/analyzeTweet', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
              content: contexts,
              debug: false
            })
          });
          
          if (response.ok) {
            const data = await response.json();
            topics = data.keywords || [];
          }
        } catch (error) {
          console.error('Error analyzing topics with LLM:', error);
        }
      }
      
      return {
        voteCounts,
        profession,
        topics: topics.slice(0, 3), // Take top 3 topics
        credibilityScore: calculateCredibilityScore(voteCounts),
        activityLevel: calculateActivityLevel(votes)
      };
    }


    function calculateCredibilityScore(voteCounts) {
      // Simple scoring algorithm - can be enhanced
      const total = voteCounts.total || 1;
      const fakeRatio = voteCounts['Fake'] / total;
      const expertRatio = voteCounts['Expert'] / total;
      
      // Score from 0-100
      return Math.round((1 - fakeRatio) * 50 + expertRatio * 50);
    }

    function calculateActivityLevel(votes) {
      if (votes.length === 0) return 'New';
      const daysSinceFirstVote = (new Date() - new Date(votes[votes.length - 1].createdAt)) / (1000 * 60 * 60 * 24);
      
      if (daysSinceFirstVote < 7) return 'Active';
      if (votes.length > 20) return 'Very Active';
      if (votes.length > 10) return 'Active';
      return 'Occasional';
    }

    // Auxiliary function
    function createStatItem(value, label) {
      const statItem = document.createElement('div');
      statItem.className = 'stat-item';
      
      const statValue = document.createElement('div');
      statValue.className = 'stat-value';
      statValue.textContent = value;
      
      const statLabel = document.createElement('div');
      statLabel.className = 'stat-label';
      statLabel.textContent = label;
      
      statItem.appendChild(statValue);
      statItem.appendChild(statLabel);
      return statItem;
    }

    // List of common words to exclude from topics
    const commonWords = ['the', 'and', 'that', 'have', 'for', 'not', 'with', 'this', 'just', 'like', 'but', 'what'];

    function renderPersona(analysis, userData) {
      const personaContent = document.getElementById('persona-content');
      if (!personaContent) return;

      // clean content
      personaContent.innerHTML = '';

      // create persona 
      const personaCard = document.createElement('div');
      personaCard.className = 'persona-card';

      // head area
      const header = document.createElement('div');
      header.className = 'persona-header';
      
      const avatar = document.createElement('div');
      avatar.className = 'persona-avatar';
      avatar.textContent = userData.username?.charAt(0).toUpperCase() || 'U';
      
      const headerText = document.createElement('div');
      const title = document.createElement('h3');
      title.textContent = `${userData.username || 'User'}'s Persona`;
      headerText.appendChild(title);
      
      header.appendChild(avatar);
      header.appendChild(headerText);
      personaCard.appendChild(header);

      // Status area
      const statsSection = document.createElement('div');
      statsSection.className = 'persona-stats';
      
      // Ensure the existence of the analysis data
      if (analysis && analysis.voteCounts) {
        statsSection.appendChild(createStatItem(analysis.voteCounts.total || 0, 'Total Votes'));
        statsSection.appendChild(createStatItem(analysis.credibilityScore || 0, 'Credibility Score'));
        statsSection.appendChild(createStatItem(analysis.activityLevel || 'New', 'Activity Level'));
      }
      
      personaCard.appendChild(statsSection);

      // Describe the area
      const description = document.createElement('div');
      description.className = 'persona-description';
      
      // Use the stored description or generate a default one
      if (userData.persona?.description) {
        description.textContent = userData.persona.description;
      } else {
        description.textContent = `Welcome! Your persona is being generated...`;
      }
      
      personaCard.appendChild(description);

      // Add to the page
      personaContent.appendChild(personaCard);
    }
    
    toggleHistoryBtn.addEventListener('click', async () => {
        if (userProfile.style.display === 'none') {
            await loadUserVotes();
            userProfile.style.display = 'block';
            toggleHistoryBtn.textContent = 'Hide Vote History';
        } else {
            userProfile.style.display = 'none';
            toggleHistoryBtn.textContent = 'Show Vote History';
        }
    });

    async function showMainContent() {
        document.getElementById('auth-container').style.display = 'none';
        mainContent.style.display = 'block';
        // The voting history is hidden by default
        userProfile.style.display = 'none';
        toggleHistoryBtn.textContent = 'Show Vote History';
        // The profile information is hidden by default
        profileInfo.style.display = 'none';
        profileBtn.textContent = 'View Profile';
    }
  
    // Switch form display
    showRegisterLink.addEventListener('click', (e) => {
      e.preventDefault();
      loginForm.style.display = 'none';
      registerForm.style.display = 'block';
      clearStatus();
    });
  
    showLoginLink.addEventListener('click', (e) => {
      e.preventDefault();
      registerForm.style.display = 'none';
      loginForm.style.display = 'block';
      clearStatus();
    });
  
    // Check whether the user has logged in
    checkAuthStatus();
  
    // Login button click event
    loginBtn.addEventListener('click', async () => {
      const usernameOrEmail = document.getElementById('login-username').value;
      const password = document.getElementById('login-password').value;
  
      if (!usernameOrEmail || !password) {
        showStatus('Please enter your username/email and password', 'error');
        return;
      }
  
      try {
        const response = await fetch('http://localhost:3000/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            usernameOrEmail,
            password
          }),
        });
  
        const data = await response.json();
  
        if (response.ok) {
          // Save the token and user information to chrome.storage
          await chrome.storage.local.set({
            authToken: data.token,
            user: data.user
          });
          
          showStatus('Login successfully', 'success');
          showMainContent();
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]?.id) {
              chrome.tabs.sendMessage(
                tabs[0].id, 
                { action: "loginSuccess" },
                (response) => {
                  if (chrome.runtime.lastError) {
                    console.log("Content script not loaded yet:", chrome.runtime.lastError);
                  
                  }
                }
              );
            }
          });
        } else {
          showStatus(data.error || 'Login unsuccessfully', 'error');
        }
      } catch (error) {
        console.error('Login error:', error);
        showStatus('Login unsuccessfully, please check your netork connection', 'error');
      }
    });
  
    // Registration button click event
    // Modify in the click event handling of registerBtn
    registerBtn.addEventListener('click', async () => {
      const username = document.getElementById('register-username').value;
      const email = document.getElementById('register-email').value;
      const password = document.getElementById('register-password').value;
      const twitterUsername = document.getElementById('register-twitterusername').value;

      if (!username || !email || !password || !twitterUsername) {
        showStatus('Please fill all fields', 'error');
        return;
      }

      try {
        const response = await fetch('http://localhost:3000/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username,
            email,
            password,
            twitterUsername
          }),
        });

        const data = await response.json();

        if (response.ok) {
          await chrome.storage.local.set({
            authToken: data.token,
            user: {
              ...data.user,
              persona: data.user.persona || {
                description: `New user with no voting history yet`,
                credibilityScore: 50,
                activityLevel: 'New',
                votingTendency: 'Balanced',
                topTopics: [],
                lastUpdated: new Date().toISOString()
              }
            }
          });
          
          showStatus('Register successfully', 'success');
          showMainContent();
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]?.id) {
              chrome.tabs.sendMessage(
                tabs[0].id, 
                { action: "loginSuccess" },
                (response) => {
                  if (chrome.runtime.lastError) {
                    console.log("Content script not loaded yet:", chrome.runtime.lastError);
                  
                  }
                }
              );
            }
          });
        } else {
          showStatus(data.error || 'Register unsuccessfully', 'error');
        }
      } catch (error) {
        console.error('Register error:', error);
        showStatus('Register unsuccessfully, please check your network connection', 'error');
      }
    });
  
    // Exit the login button click event
    logoutBtn.addEventListener('click', async () => {
      try {
        const { authToken } = await chrome.storage.local.get('authToken');
        
        if (authToken) {
          await fetch('http://localhost:3000/logout', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${authToken}`
            }
          });
        }
        
        await chrome.storage.local.remove(['authToken', 'user']);
        showAuthForms();
        showStatus('Log out successfully', 'success');
      } catch (error) {
        console.error('Log out error:', error);
        showStatus('Log out unsuccessfully', 'error');
      }
    });
  
    // Display status message
    function showStatus(message, type) {
  // Don't override if we're showing the guide
      if (!statusMessage.innerHTML.includes('guide-content')) {
        statusMessage.textContent = message;
        statusMessage.className = type;
        statusMessage.style.display = 'block';
        
        setTimeout(() => {
          // Only hide if it's not the guide content
          if (!statusMessage.innerHTML.includes('guide-content')) {
            statusMessage.style.display = 'none';
          }
        }, 5000);
      }
    }
  
    // Clear the status message
    function clearStatus() {
      statusMessage.style.display = 'none';
      statusMessage.textContent = '';
    }
  
    // Display the main content
    // async function showMainContent() {
    // document.getElementById('auth-container').style.display = 'none';
    // mainContent.style.display = 'block';
    // Load the user voting records
    // await loadUserVotes();
    // }

    // Add event listeners for the refresh button

  


    refreshBtn.addEventListener('click', async () => {
      await loadUserVotes();
      showStatus('Data refreshed', 'success');
    });

    // Display the authentication form
    function showAuthForms() {
      document.getElementById('auth-container').style.display = 'block';
      mainContent.style.display = 'none';
      loginForm.style.display = 'block';
      registerForm.style.display = 'none';
      
      // clean the list
      document.getElementById('login-username').value = '';
      document.getElementById('login-password').value = '';
      document.getElementById('register-username').value = '';
      document.getElementById('register-email').value = '';
      document.getElementById('register-password').value = '';
    }
    
    // New function: Load user voting records
    async function loadUserVotes() {
      const voteHistory = document.getElementById('vote-history');
      voteHistory.innerHTML = '<p class="loading-text">Loading your vote history...</p>';
      
      try {
          const { authToken } = await chrome.storage.local.get('authToken');
          if (!authToken) return;
          
          const response = await fetch('http://localhost:3000/userVotes', {
              headers: {
                  'Authorization': `Bearer ${authToken}`
              }
          });
          
          if (!response.ok) {
              throw new Error('Failed to fetch vote history');
          }
          
          const votes = await response.json();
          renderVoteHistory(votes);
      } catch (error) {
          console.error('Error loading vote history:', error);
          voteHistory.innerHTML = `<p class="error-text">Error loading your vote history: ${error.message}</p>`;
      }
    }
  
    // New function: Render the voting record
    function renderVoteHistory(votes) {
      const voteHistory = document.getElementById('vote-history');
      
      if (votes.length === 0) {
          voteHistory.innerHTML = '<p>No voting history found.</p>';
          return;
      }
      
      voteHistory.innerHTML = '';
      
      votes.forEach(vote => {
          const voteItem = document.createElement('div');
          voteItem.className = `vote-item ${vote.newsStatus.toLowerCase().replace('-', '')}`;
          
          const content = document.createElement('div');
          content.className = 'vote-content';
          content.textContent = vote.twitterContext || 'No content available';
          content.title = vote.twitterContext; 
          
          const meta = document.createElement('div');
          meta.className = 'vote-meta';
          
          const status = document.createElement('span');
          status.textContent = `Voted as: ${vote.newsStatus} (${vote.areYouPro ? 'Yes' : 'No'})`;
          
          const date = document.createElement('span');
          date.textContent = new Date(vote.createdAt).toLocaleDateString();
          
          meta.appendChild(status);
          meta.appendChild(date);
          
          voteItem.appendChild(content);
          voteItem.appendChild(meta);
          
          voteHistory.appendChild(voteItem);
      });
    }

    // Check the certification status
    async function checkAuthStatus() {
      const { authToken, user } = await chrome.storage.local.get(['authToken', 'user']);
      if (authToken && user) {
        try {
          const response = await fetch('http://localhost:3000/user', {
            headers: {
              'Authorization': `Bearer ${authToken}`
            }
          });

          if (response.ok) {
            const userData = await response.json();
            // Make sure the persona exists. If it doesn't exist, create a default value
            if (!userData.persona) {
              userData.persona = {
                description: `New ${userData.profession || 'user'} with no voting history yet`,
                credibilityScore: 50,
                activityLevel: 'New',
                votingTendency: 'Balanced',
                topTopics: [],
                lastUpdated: new Date().toISOString()
              };
            }
            await chrome.storage.local.set({ 
              authToken,
              user: userData
            });
            showMainContent();
          } else {
            await chrome.storage.local.remove(['authToken', 'user']);
            showAuthForms();
          }
        } catch (error) {
          console.error('Error verifying token:', error);
          showAuthForms();
        }
      } else {
        showAuthForms();
      }
    }
  });


  // Add these auxiliary functions (if not defined yet)
function getVotingTendency(voteCounts) {
  const total = voteCounts.total || 1;
  const fakeRatio = voteCounts['Fake'] / total;
  const notFakeRatio = voteCounts['Not-Fake'] / total;
  
  if (fakeRatio > 0.7) return 'often makes fake judgments about the news';
  if (notFakeRatio > 0.7) return 'often makes more judgments that twitters are not-fake';
  return 'makes a relatively balanced judgment in previous votes';
}

function getCredibilityDescription(score) {
  if (score > 80) return 'showing a high credit in our system';
  if (score > 60) return 'showing credible in our system';
  if (score > 40) return 'showing some credit in our system';
  if (score > 20) return 'showing a low credit in our system';
  return 'showing  completely untrustworthy in our system';
}
