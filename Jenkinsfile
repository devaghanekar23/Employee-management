
pipeline {
    agent any

    environment {
        DOCKER_IMAGE   = 'devaghanekar/employee-management'
        IMAGE_TAG      = "${BUILD_NUMBER}"
        DOCKER_CRED_ID = 'docker-hub-credentials'

        DEV_NAMESPACE  = 'employee-app-dev'
        TEST_NAMESPACE = 'employee-app-test'
        PROD_NAMESPACE = 'employee-app-prod'

        SERVICE_NAME = 'employee-app-service'
    }

    options {
        skipDefaultCheckout(true)
    }

    stages {

        // 1. Checkout
        stage('Checkout') {
            steps {
                git branch: 'master',
                    url: 'https://github.com/devaghanekar23/Employee-management.git'
            }
        }

        // 2. Build Docker Image
        stage('Build Docker Image') {
            steps {
                sh 'docker build -t ${DOCKER_IMAGE}:${IMAGE_TAG} .'
            }
        }

        // 3. Push Docker Image
        stage('Push Docker Image') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKER_CRED_ID}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        set +x
                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        docker push ${DOCKER_IMAGE}:${IMAGE_TAG}
                    '''
                }
            }
        }

        // 4. Development
        stage('Development') {
            steps {
                script {
                    deployEnvironment(env.DEV_NAMESPACE, 'dev')
                }
            }
        }

        // 5. Testing
        stage('Testing') {
            steps {
                script {
                    deployEnvironment(env.TEST_NAMESPACE, 'test')
                }
            }
        }

        // 6. Manual Approval
        stage('Production Approval') {
            steps {
                timeout(time: 30, unit: 'MINUTES') {
                    input(
                        message: 'Testing successful! Approve Production deployment?',
                        ok: 'Approve'
                    )
                }
            }
        }

        // 7. Production
        stage('Production') {
            steps {
                script {
                    deployEnvironment(env.PROD_NAMESPACE, 'prod')
                }
            }
        }

        // 8. Final Verification
        stage('Final Verification') {
            steps {
                sh '''
                    echo "===== DEVELOPMENT ====="
                    kubectl get pods,svc,hpa -n ${DEV_NAMESPACE}

                    echo "===== TESTING ====="
                    kubectl get pods,svc,hpa -n ${TEST_NAMESPACE}

                    echo "===== PRODUCTION ====="
                    kubectl get pods,svc,hpa -n ${PROD_NAMESPACE}
                '''
            }
        }
    }

    post {
        success {
            echo "All environments deployed successfully!"
            echo "Image: ${env.DOCKER_IMAGE}:${env.IMAGE_TAG}"
        }

        failure {
            echo "Deployment failed. Check Jenkins console."
        }

        always {
            sh '''
                docker image rm ${DOCKER_IMAGE}:${IMAGE_TAG} || true
                docker logout || true
            '''
        }
    }
}


// =====================================
// COMMON BLUE-GREEN DEPLOYMENT FUNCTION
// =====================================

def deployEnvironment(String namespace, String environmentName) {

    echo "Starting ${environmentName} deployment"

    // 1. Create namespace
    sh """
        kubectl create namespace ${namespace} \
          --dry-run=client -o yaml | kubectl apply -f -
    """

    // 2. Remove old HPAs
    // HPA is temporarily disabled for single-node Minikube.
    sh """
        kubectl delete hpa \
          employee-app-hpa-blue \
          employee-app-hpa-green \
          -n ${namespace} \
          --ignore-not-found=true
    """

    // 3. Deploy ConfigMap, Secret, PVC and MySQL
    sh """
        for file in configmap.yml secret.yml pvc.yml mysql.yml
        do
            sed 's|namespace: employee-app|namespace: ${namespace}|g' \
              k8s/\\$file | kubectl apply -f -
        done

        kubectl rollout status deployment/mysql \
          -n ${namespace} --timeout=300s
    """

    // 4. Create application Service if not present
    sh """
        if ! kubectl get svc ${env.SERVICE_NAME} \
          -n ${namespace} >/dev/null 2>&1; then

            sed -e 's|namespace: employee-app|namespace: ${namespace}|g' \
                -e 's|type: NodePort|type: ClusterIP|g' \
                -e '/nodePort:/d' \
                k8s/service.yml | kubectl apply -f -
        fi
    """

    // 5. Detect currently active color
    def activeColor = sh(
        script: """
            kubectl get svc ${env.SERVICE_NAME} \
              -n ${namespace} \
              -o jsonpath='{.spec.selector.version}' 2>/dev/null || true
        """,
        returnStdout: true
    ).trim()

    def newColor = (activeColor == 'blue') ? 'green' : 'blue'

    echo "Current active color: ${activeColor ?: 'none'}"
    echo "New deployment color: ${newColor}"

    // 6. Apply only Deployment from template.
    // HPA section is excluded.
    // Force one replica and prevent extra rollout surge.
    sh """
        awk '/^---[[:space:]]*\\$/ {exit} {print}' \
          k8s/templates/deployment.tpl.yml | \
        sed -E \
          -e 's|namespace: employee-app|namespace: ${namespace}|g' \
          -e 's|__COLOR__|${newColor}|g' \
          -e 's|__IMAGE__|${env.DOCKER_IMAGE}:${env.IMAGE_TAG}|g' \
          -e 's/^([[:space:]]*replicas:).*/\\\\1 1/' \
          -e 's|maxUnavailable: 0|maxUnavailable: 1|' \
          -e 's|maxSurge: 1|maxSurge: 0|' \
          | kubectl apply -f -

        kubectl rollout status deployment/employee-app-${newColor} \
          -n ${namespace} --timeout=300s
    """

    echo "${newColor} deployment is ready!"

    // 7. Smoke Test before traffic switch
    def smokePod = "smoke-${environmentName}-${env.BUILD_NUMBER}"

    sh """
        POD_IP=\\$(kubectl get pods \
          -n ${namespace} \
          -l app=employee-app,version=${newColor} \
          -o jsonpath='{.items[0].status.podIP}')

        test -n "\\$POD_IP"

        echo "Testing application at: \\$POD_IP"

        kubectl run ${smokePod} \
          --rm -i --restart=Never \
          --image=busybox:1.36 \
          -n ${namespace} -- \
          wget -q -T 10 -O /dev/null \
          http://\\$POD_IP:3000/login
    """

    echo "${environmentName} smoke test passed!"

    
    
    // 8. Switch traffic with rollback protection

    withEnv([
        "NAMESPACE=${namespace}",
        "SERVICE_NAME=${env.SERVICE_NAME}",
        "NEW_COLOR=${newColor}",
        "OLD_COLOR=${activeColor}"
    ]) {
        sh '''
            set -e

            kubectl patch svc "$SERVICE_NAME" \
              -n "$NAMESPACE" \
              -p "{\"spec\":{\"selector\":{\"app\":\"employee-app\",\"version\":\"$NEW_COLOR\"}}}"

            NEW_POD_IP=$(kubectl get pods \
              -n "$NAMESPACE" \
              -l "app=employee-app,version=$NEW_COLOR" \
              -o jsonpath='{.items[0].status.podIP}')

            VERIFIED=false

            for attempt in $(seq 1 30); do

                ENDPOINTS=$(kubectl get endpoints "$SERVICE_NAME" \
                  -n "$NAMESPACE" \
                  -o jsonpath='{.subsets[*].addresses[*].ip}')

                if echo "$ENDPOINTS" | tr ' ' '\\n' | grep -Fxq "$NEW_POD_IP"; then
                    VERIFIED=true
                    break
                fi

                sleep 2
            done

            if [ "$VERIFIED" != "true" ]; then
                echo "Endpoint verification failed!"

                if [ -n "$OLD_COLOR" ]; then
                    kubectl patch svc "$SERVICE_NAME" \
                      -n "$NAMESPACE" \
                      -p "{\"spec\":{\"selector\":{\"app\":\"employee-app\",\"version\":\"$OLD_COLOR\"}}}"
                fi

                exit 1
            fi

            echo "Traffic successfully switched to $NEW_COLOR"
        '''
    }



    // 9. Scale down old deployment after successful traffic switch
    if (activeColor == 'blue' || activeColor == 'green') {

        sh """
            kubectl scale deployment/employee-app-${activeColor} \
              --replicas=0 \
              -n ${namespace}
        """

        echo "Old ${activeColor} deployment scaled down."
    }

    echo "${environmentName} deployment completed!"
    echo "Live color: ${newColor}"
}
